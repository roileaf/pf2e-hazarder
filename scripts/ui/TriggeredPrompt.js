import { MODULE_ID } from '../constants.js';
import { REACTION_OPTION } from '../services/actionSpend.js';
import { stripHtml } from '../parser/inline.js';
import { pickTarget } from './AimWindow.js';
import { tokenArt } from './aimView.js';

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The hazard's other abilities that `item`'s text names ("…exposing the creature to the haunt's
 * burn knowledge effect"): the rules a reader needs next, which otherwise only show on the
 * hazard's own turn. Strikes are handled by `referencedStrikes`.
 */
export function referencedAbilities(actor, item) {
  const text = stripHtml(item?.system?.description?.value).toLowerCase();
  if (!text) return [];
  return [...(actor?.items ?? [])].filter((other) => {
    if (other.id === item.id || other.type !== 'action') return false;
    if (other.system?.actionType?.value === 'reaction') return false;
    const name = String(other.name ?? '')
      .trim()
      .toLowerCase();
    return name.length >= 4 && new RegExp(`\\b${escapeRegExp(name)}\\b`).test(text);
  });
}

const slugify = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * What a Strike that hits brings with it: its attack effects ("Grab") and the abilities its text
 * names, as the hazard's own items.
 */
export function strikeFollowUps(actor, item) {
  const slugs = new Set(item?.system?.attackEffects?.value ?? []);
  const effects = [...(actor?.items ?? [])].filter(
    (other) =>
      other.id !== item?.id &&
      other.type === 'action' &&
      slugs.has(other.slug ?? slugify(other.name)),
  );
  const named = referencedAbilities(actor, item).filter((a) => !effects.includes(a));
  return [...effects, ...named];
}

/**
 * The Strikes `item`'s text calls for ("…making a spear Strike against the triggering creature").
 * A named Strike wins; "a Strike" with no name means the hazard's only one.
 */
export function referencedStrikes(actor, item) {
  const text = stripHtml(item?.system?.description?.value).toLowerCase();
  if (!text) return [];
  const strikes = [...(actor?.items ?? [])].filter((i) => i.type === 'melee');
  const named = strikes.filter((s) => {
    const name = String(s.name ?? '')
      .trim()
      .toLowerCase();
    return name.length >= 3 && new RegExp(`\\b${escapeRegExp(name)}\\b`).test(text);
  });
  if (named.length) return named;
  return strikes.length === 1 && /\bstrikes?\b/.test(text) ? strikes : [];
}

/** A GM-only card with attack and damage buttons, as on the hazard's turn card. */
async function postStrikeCard(tokenDoc, item, strikes) {
  const data = strikes
    .map((s) => {
      const strike = tokenDoc.actor?.system?.actions?.find((a) => a.item?.id === s.id);
      if (!strike) return null;
      return {
        id: s.id,
        name: s.name,
        variants: (strike.variants ?? []).map((v, index) => ({ index, label: v.label })),
        hasDamage: typeof strike.damage === 'function',
      };
    })
    .filter(Boolean);
  if (!data.length) return null;
  const content = await foundry.applications.handlebars.renderTemplate(
    `modules/${MODULE_ID}/templates/reaction-strikes.hbs`,
    {
      title: game.i18n.format('PF2E_HAZARDER.Trigger.Strikes', { reaction: item.name }),
      tokenUuid: tokenDoc.uuid,
      strikes: data,
    },
  );
  return ChatMessage.create({
    content,
    whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
    speaker: ChatMessage.getSpeaker({ token: tokenDoc }),
    flags: { [MODULE_ID]: { kind: 'reaction-strikes' } },
  });
}

/** Feet between two tokens on the map (PF2e's own measure), or null when it can't be told. */
function distanceTo(fromId, toId, reach = null) {
  const from = canvas.tokens?.get(fromId);
  const to = canvas.tokens?.get(toId);
  return from && to ? (from.distanceTo?.(to, { reach }) ?? null) : null;
}

const NOT_TARGETS = new Set(['hazard', 'loot', 'party', 'vehicle']);

/**
 * Creature tokens the GM may aim a hazard's Strike at: `{ id, name, img, scale }`, most likely first (whoever
 * the GM has targeted, then player characters, then others in the fight; the nearest of them first). Empty when the hazard
 * is not on the scene being viewed, where nothing can be targeted.
 */
export function strikeTargetChoices(tokenDoc) {
  const scene = globalThis.canvas?.scene;
  if (!scene || tokenDoc.parent?.id !== scene.id) return [];
  const targeted = new Set([...(game.user.targets ?? [])].map((t) => t.id));
  const fighting = new Set([...(game.combat?.combatants ?? [])].map((c) => c.tokenId));
  const rank = (t) =>
    targeted.has(t.id) ? 0 : t.actor.type === 'character' ? 1 : fighting.has(t.id) ? 2 : 3;
  return [...scene.tokens]
    .filter((t) => t.id !== tokenDoc.id && t.actor && !NOT_TARGETS.has(t.actor.type))
    .map((t) => ({ token: t, rank: rank(t), feet: distanceTo(tokenDoc.id, t.id) ?? 0 }))
    .sort((a, b) => a.rank - b.rank || a.feet - b.feet || a.token.name.localeCompare(b.token.name))
    .map(({ token }) => ({ id: token.id, name: token.name, ...tokenArt(token) }));
}

/** What the target window needs about `strikes` (`{ id, strike }`, PF2e's own Strike data) and the map. */
function aimState(tokenDoc, strikes, rest) {
  return {
    strikes: strikes.map(({ id, strike }) => ({
      id,
      name: strike.item?.name ?? '',
      item: strike.item,
      variants: (strike.variants ?? []).map((v) => v.label),
    })),
    strikeId: strikes[0].id,
    units: canvas.scene?.grid?.units || 'ft',
    distance: (id, reach) => distanceTo(tokenDoc.id, id, reach),
    ...rest,
  };
}

// The target Hazarder set last. Still being targeted afterwards makes it a leftover, not a choice.
let aimedId = null;

/** Make `token` (a canvas token) the user's only target: pf2e reads a roll's target from there. */
export function aimAt(token) {
  for (const other of [...(game.user.targets ?? [])]) {
    if (other.id !== token.id) other.setTarget(false, { releaseOthers: false });
  }
  token.setTarget(true, { releaseOthers: true });
  aimedId = token.id;
}

/**
 * Before a hazard's Strike: who is it aimed at? A target the GM picked by hand stands. Otherwise
 * the GM picks one here; creatures in `attacked` (token ids, already attacked this turn) are
 * listed last and marked. `variant` is the attack button that was clicked and `penalty` where the
 * hazard's multiple attack penalty stands. Resolves to the variant to roll, or null when the GM
 * backs out.
 */
export async function aimStrike(
  tokenDoc,
  strike,
  { variant = 0, attacked = new Set(), penalty = {} } = {},
) {
  const current = [...(game.user.targets ?? [])];
  const byHand = current.length && !(current.length === 1 && current[0].id === aimedId);
  if (byHand) return variant;
  const all = strikeTargetChoices(tokenDoc);
  if (!all.length) return variant;
  const fresh = all.filter((t) => !attacked.has(t.id));
  // Start on someone new; if the last target is the only one left unattacked, on them.
  const leftover = fresh.filter((t) => t.id === aimedId && fresh.length > 1);
  const targets = [
    ...fresh.filter((t) => !leftover.includes(t)),
    ...leftover,
    ...all.filter((t) => attacked.has(t.id)),
  ];
  const picked = await pickTarget(
    game.i18n.format('PF2E_HAZARDER.Turn.AimTitle', { strike: strike.item?.name ?? '' }),
    aimState(tokenDoc, [{ id: strike.item?.id, strike }], { variant, targets, attacked, penalty }),
  );
  const token = picked?.target ? canvas.tokens?.get(picked.target) : null;
  if (!token) return null;
  aimAt(token);
  return picked.variant;
}

/**
 * "…makes a spear Strike against the triggering creature": the GM picks that creature and the
 * Strike is rolled against it. Resolves to false when there is nobody to pick or the GM defers.
 */
async function rollReactionStrike(tokenDoc, item, strikes, penalty) {
  const usable = strikes
    .map((s) => ({
      id: s.id,
      name: s.name,
      strike: tokenDoc.actor?.system?.actions?.find((a) => a.item?.id === s.id),
    }))
    .filter((s) => s.strike);
  const targets = strikeTargetChoices(tokenDoc);
  if (!usable.length || !targets.length) return false;
  const picked = await pickTarget(
    game.i18n.format('PF2E_HAZARDER.Trigger.StrikeTitle', { reaction: item.name }),
    aimState(tokenDoc, usable, { variant: penalty.step ?? 0, targets, penalty, later: true }),
  );
  const token = picked?.target ? canvas.tokens?.get(picked.target) : null;
  if (!token) return false;
  aimAt(token);
  const { variants = [] } = (usable.find((s) => s.id === picked.strike) ?? usable[0]).strike;
  await (variants[picked.variant] ?? variants[0])?.roll({ options: [REACTION_OPTION] });
  return true;
}

/**
 * Posts a reaction, then what it needs to be resolved: each ability its text names, and the
 * Strike it calls for. The GM picks the Strike's target and it is rolled; if they defer, or the
 * target can't be picked here, a card with the Strike's buttons is posted to use later.
 * On the hazard's own turn `penalty` says where its multiple attack penalty stands; on another
 * creature's turn there is none.
 */
export async function postReaction(tokenDoc, item, { penalty = {} } = {}) {
  const actor = tokenDoc.actor;
  await item.toMessage();
  for (const ability of referencedAbilities(actor, item)) await ability.toMessage();
  const strikes = referencedStrikes(actor, item);
  if (!strikes.length) return;
  if (!(await rollReactionStrike(tokenDoc, item, strikes, penalty))) {
    await postStrikeCard(tokenDoc, item, strikes);
  }
}

/** After a critical failure. Resolves to whether the reaction was posted. */
export async function showTriggered(tokenDoc, plan) {
  const name = tokenDoc.name;
  const item = plan.reactionItemId ? tokenDoc.actor?.items.get(plan.reactionItemId) : null;
  const { DialogV2 } = foundry.applications.api;
  const title = game.i18n.format('PF2E_HAZARDER.Triggered.Title', { name });
  if (!item) {
    // Nothing to post: inform the GM without offering a reaction.
    await DialogV2.prompt({
      window: { title },
      content: `<p>${game.i18n.localize('PF2E_HAZARDER.Triggered.NoReaction')}</p>`,
    });
    return false;
  }
  const fire = await DialogV2.confirm({
    window: { title },
    content: `<p>${game.i18n.localize('PF2E_HAZARDER.Triggered.Body')}</p>`,
    yes: { label: game.i18n.localize('PF2E_HAZARDER.Triggered.Fire') },
  });
  if (fire) await postReaction(tokenDoc, item);
  return !!fire;
}

/**
 * A hazard joined the encounter: triggering it is what started its part in the fight, so its
 * reaction comes first. Asks the GM unless `ask` is false. Resolves to whether it was posted.
 */
export async function offerTriggerReaction(tokenDoc, plan, { ask = true } = {}) {
  const item = plan.reactionItemId ? tokenDoc.actor?.items.get(plan.reactionItemId) : null;
  if (!item) return false;
  if (ask) {
    const data = {
      name: foundry.utils.escapeHTML(tokenDoc.name),
      reaction: foundry.utils.escapeHTML(item.name),
    };
    const fire = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.format('PF2E_HAZARDER.Trigger.Title', { name: tokenDoc.name }) },
      content: `<p>${game.i18n.format('PF2E_HAZARDER.Trigger.Body', data)}</p>`,
      yes: { label: game.i18n.localize('PF2E_HAZARDER.Triggered.Fire') },
    });
    if (!fire) return false;
  }
  await postReaction(tokenDoc, item);
  return true;
}

/** Damage took the hazard to its Broken Threshold or to 0 HP: does that disable it? */
export async function confirmHpDisable(tokenDoc, stage) {
  const hp = tokenDoc.actor?.system?.attributes?.hp ?? {};
  const data = {
    name: foundry.utils.escapeHTML(tokenDoc.name),
    hp: hp.value ?? 0,
    threshold: hp.brokenThreshold ?? Math.floor((hp.max ?? 0) / 2),
  };
  const key = stage === 'destroyed' ? 'Destroyed' : 'Broken';
  return !!(await foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.format(`PF2E_HAZARDER.Hp.${key}Title`, { name: tokenDoc.name }) },
    content: `<p>${game.i18n.format(`PF2E_HAZARDER.Hp.${key}Body`, data)}</p>`,
    yes: { label: game.i18n.localize('PF2E_HAZARDER.Hp.Disable') },
  }));
}
