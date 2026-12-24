import { MODULE_ID, OUTCOME_TO_DEGREE, STATUS } from '../constants.js';
import { extractCheck, matchCheck } from '../services/RollMatcher.js';
import { CHECK_TYPES, rankFromMessage } from '../services/HazardRunner.js';
import { trackerMode, trackerShown } from '../services/cardModes.js';
import { REACTION_OPTION } from '../services/actionSpend.js';
import { attackedTokenIds } from '../services/turnLog.js';
import { getSystemFlags } from '../systemCompat.js';
import {
  baseActor,
  getOrDraftPlan,
  getPlan,
  getState,
  getTrackerMessageId,
} from '../stores/hazardStore.js';
import { PlanPanel } from '../ui/PlanPanel.js';
import { rollDisable } from '../ui/TrackerCard.js';
import {
  currentHazardPool,
  findStrike,
  postSaveRequest,
  currentTurnCard,
  postEndOfTurn,
  postTurnCard,
  spendFromMessage,
  turnLogFor,
  attackPenalty,
  turnLogRows,
} from '../ui/TurnCard.js';
import { aimAt, aimStrike } from '../ui/TriggeredPrompt.js';
import { decorateCombatTracker } from '../ui/combatTrackerPool.js';
import { decorateTokenHud } from '../ui/tokenHud.js';
import { hideTrackerSecrets } from '../ui/trackerDom.js';
import {
  decorateAttackStep,
  decorateTurnCard,
  decorateTurnLog,
  nextSpent,
} from '../ui/turnCardDom.js';
import { extractSaves } from '../ui/routineParts.js';
import { buildCheckRequest } from '../ui/checkRequest.js';
import {
  isHazardTurn,
  shouldPromptForPlan,
  shouldSkipTurn,
  trackerNeedsBump,
  turnAdvanced,
} from './predicates.js';

async function confirmReview(actor) {
  return foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.format('PF2E_HAZARDER.Plan.Title', { name: actor.name }) },
    content: `<p>${game.i18n.format('PF2E_HAZARDER.Plan.Review', { name: foundry.utils.escapeHTML(actor.name) })}</p>`,
  });
}

function instanceLabel(tokenDoc, instanceKey) {
  const [componentId, index] = instanceKey.split(':');
  const { components } = getOrDraftPlan(tokenDoc.actor).plan;
  const comp = components.find((c) => c.id === componentId);
  if (!comp) return instanceKey;
  if (comp.count > 1) return `${comp.name} ${Number(index) + 1}`;
  // A hazard's only instance needs no label of its own: the hazard's name already identifies it.
  return components.length > 1 ? comp.name : null;
}

function bindApplyLater(runner, message, root) {
  // Covers checks rolled while no GM was online: the GM can apply them later.
  if (message.flags?.[MODULE_ID]?.applied || message.flags?.[MODULE_ID]?.candidates?.length) return;
  const context = getSystemFlags(message)?.context ?? message.flags?.pf2e?.context;
  if (!context || !CHECK_TYPES.has(context.type)) return;
  if (matchCheck(extractCheck(context), runner.getCandidates()).kind === 'none') return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.classList.add('hazarder-card');
  btn.textContent = game.i18n.localize('PF2E_HAZARDER.Match.ApplyTo');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const res = await runner.handleCheckMessage(message);
    if (!res?.applied) btn.disabled = false;
  });
  root.append(btn);
}

function bindCandidatePicker(runner, message, root) {
  const candidates = message.flags?.[MODULE_ID]?.candidates;
  if (!candidates?.length || message.flags?.[MODULE_ID]?.applied) return;
  const context = getSystemFlags(message)?.context ?? message.flags?.pf2e?.context;
  const degree = OUTCOME_TO_DEGREE[context?.outcome];
  if (degree === undefined) return;
  const box = document.createElement('div');
  box.classList.add('hazarder-card', 'hz-picker');
  box.innerHTML = `<p>${game.i18n.localize('PF2E_HAZARDER.Match.ApplyTo')}</p>`;
  for (const c of candidates) {
    const tokenDoc = runner.resolveToken(c.tokenId);
    if (!tokenDoc) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    const label = instanceLabel(tokenDoc, c.instanceKey);
    btn.textContent = label ? `${tokenDoc.name} · ${label}` : tokenDoc.name;
    btn.addEventListener('click', async () => {
      const buttons = box.querySelectorAll('button');
      buttons.forEach((b) => (b.disabled = true));
      let applied = false;
      try {
        const events = await runner.apply(tokenDoc, {
          instanceKey: c.instanceKey,
          disableId: c.disableId,
          degree,
          actorUuid: message.speaker?.actor ?? null,
          messageId: message.id,
          userId: message.author?.id ?? null,
          isReroll: !!context.isReroll,
          rank: rankFromMessage(message, extractCheck(context).statistic),
          actorName: message.actor?.name ?? null,
        });
        if (events.some((e) => e.type !== 'ignored')) {
          applied = true;
          await message.setFlag(MODULE_ID, 'applied', true);
        }
      } finally {
        if (!applied) buttons.forEach((b) => (b.disabled = false));
      }
    });
    box.append(btn);
  }
  root.append(box);
}

async function onCardClick(runner, event) {
  const el = event.target.closest('[data-hz-action]');
  if (!el) return;
  // Buttons inside a <summary> must not also fold/unfold their block.
  if (el.tagName === 'BUTTON' && el.closest('summary')) event.preventDefault();
  const card = el.closest('[data-token-uuid]');
  const tokenUuid = el.dataset.tokenUuid ?? card?.dataset.tokenUuid;
  const action = el.dataset.hzAction;
  if (action === 'toggle-collapse') {
    el.closest('.hazarder-card')?.classList.toggle('hz-collapsed');
    return;
  }
  if (action === 'spend') {
    if (!game.user.isGM) return;
    const message = game.messages.get(el.closest('[data-message-id]')?.dataset.messageId ?? '');
    if (!message) return;
    const spent = message.getFlag(MODULE_ID, 'spent') ?? 0;
    return message.setFlag(MODULE_ID, 'spent', nextSpent(spent, Number(el.dataset.index)));
  }
  if (action === 'disable') {
    return rollDisable({
      tokenUuid,
      instanceKey: el.dataset.instanceKey,
      disableId: el.dataset.disableId,
    });
  }
  const tokenDoc = tokenUuid ? await fromUuid(tokenUuid) : null;
  if (!tokenDoc) return;
  if (action === 'save-targets') {
    if (!game.user.isGM) return;
    const source = el.dataset.itemId
      ? tokenDoc.actor?.items.get(el.dataset.itemId)?.system.description?.value
      : tokenDoc.actor?.system.details.routine;
    const save = extractSaves(source)[Number(el.dataset.saveIndex)];
    const fromItem = el.dataset.itemId ? tokenDoc.actor?.items.get(el.dataset.itemId) : null;
    return save ? postSaveRequest(tokenDoc, save.raw, fromItem) : undefined;
  }
  if (action === 'item-info')
    return tokenDoc.actor?.items.get(el.dataset.itemId)?.sheet.render(true);
  if (action === 'item') return tokenDoc.actor?.items.get(el.dataset.itemId)?.toMessage();
  if (action === 'strike' || action === 'strike-damage' || action === 'strike-critical') {
    const strike = findStrike(tokenDoc.actor, el.dataset.itemId);
    if (!strike) return;
    if (action === 'strike') {
      // Aim first: the outcome, and the damage that follows, need a target.
      const reaction = !!el.closest('.hz-reaction-strikes');
      const variant = await aimStrike(tokenDoc, strike, {
        variant: Number(el.dataset.variant),
        attacked: attackedTokenIds(turnLogFor(tokenDoc)),
        penalty: reaction ? {} : attackPenalty(tokenDoc),
      });
      return variant == null
        ? undefined
        : strike.variants?.[variant]?.roll({
            event,
            ...(reaction && { options: [REACTION_OPTION] }),
          });
    }
    return action === 'strike-damage' ? strike.damage?.({ event }) : strike.critical?.({ event });
  }
  if (action === 'log-damage') {
    // Damage for a Strike in the turn card's log, at the creature that Strike hit.
    const strike = findStrike(tokenDoc.actor, el.dataset.itemId);
    if (!strike) return;
    const target = el.dataset.targetUuid ? await fromUuid(el.dataset.targetUuid) : null;
    if (target?.object) aimAt(target.object);
    return el.dataset.critical ? strike.critical?.({ event }) : strike.damage?.({ event });
  }
  if (!game.user.isGM) return;
  if (action === 'hazard-sheet') return tokenDoc.actor?.sheet.render(true);
  if (action === 'post-check') {
    const [componentId] = String(el.dataset.instanceKey).split(':');
    const disable = getOrDraftPlan(tokenDoc.actor)
      .plan.components.find((c) => c.id === componentId)
      ?.disables.find((d) => d.id === el.dataset.disableId);
    if (!disable) return;
    return ChatMessage.create({
      content: buildCheckRequest(disable),
      speaker: ChatMessage.getSpeaker({ token: tokenDoc }),
    });
  }
  if (!runner.isWriter()) {
    ui.notifications.warn(game.i18n.localize('PF2E_HAZARDER.Errors.NotActiveGM'));
    return;
  }
  if (action === 'tracker') {
    await repostTracker(runner, tokenDoc, { byHand: true });
    // The log may be scrolled up: go to where the tracker now is.
    ui.chat?.scrollBottom?.();
    return;
  }
  if (action === 'show-players' || action === 'hide-players') {
    await runner.setTrackerShown(tokenDoc, action === 'show-players');
    ui.chat?.scrollBottom?.();
    return;
  }
  if (action === 'pip')
    return runner.overridePip(tokenDoc, el.dataset.instanceKey, el.dataset.disableId);
  if (action === 'toggle-disabled') return runner.toggleDisabled(tokenDoc, el.dataset.instanceKey);
  if (action === 'undo') return runner.undo(tokenDoc);
  if (action === 'reset') {
    const resetText = getPlan(tokenDoc.actor)?.resetText ?? '';
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize('PF2E_HAZARDER.Tracker.Reset') },
      content: `<p>${foundry.utils.escapeHTML(resetText)}</p>`,
    });
    if (ok) return runner.reset(tokenDoc);
    return;
  }
  if (action === 'plan') {
    const saved = await PlanPanel.open(tokenDoc.actor);
    if (saved) return runner.startHazard(tokenDoc);
  }
}

/** Move a hazard's disable tracker to the bottom of the chat log. */
async function repostTracker(runner, tokenDoc, { byHand = false } = {}) {
  await game.messages.get(getTrackerMessageId(tokenDoc) ?? '')?.delete();
  return runner.startHazard(tokenDoc, { byHand });
}

/** Hazards that predate the module (no state yet) get their first tracker on the next turn. */
async function startUntracked(runner, combat) {
  for (const c of combat.combatants) {
    if (c.actor?.type === 'hazard' && c.token && !getState(c.token)) {
      await runner.startHazard(c.token);
    }
  }
}

/**
 * PCs disable hazards on their own turns: once a round, as the hazard's turn passes, a tracker they
 * are shown is brought back within reach. One only the GM sees stays where it is, and so does one
 * the GM posts by hand.
 */
async function bumpTracker(runner, combat, prior, current) {
  if (trackerMode() === 'manual' || !turnAdvanced(prior, current)) return;
  const ended = combat.combatants.get(prior.combatantId ?? '');
  const token = ended?.token;
  if (ended?.actor?.type !== 'hazard' || !token) return;
  const state = getState(token);
  const needed = trackerNeedsBump({
    messageIds: game.messages.contents.map((m) => m.id),
    trackerId: game.messages.get(getTrackerMessageId(token) ?? '')?.id ?? null,
    status: state?.status,
    shown: trackerShown(state),
  });
  if (needed) await repostTracker(runner, token);
}

/** A hazard's turn just passed: what its routine does "at the end of its turn" is used now. */
async function endHazardTurn(combat, prior, current) {
  if (!game.settings.get(MODULE_ID, 'endOfTurnAbilities') || !turnAdvanced(prior, current)) return;
  const ended = combat.combatants.get(prior.combatantId ?? '');
  const token = ended?.token;
  if (ended?.actor?.type !== 'hazard' || !token) return;
  if (getState(token)?.status === STATUS.DISABLED) return;
  try {
    await postEndOfTurn(token, prior);
  } catch (err) {
    console.error(`${MODULE_ID} |`, err);
  }
}

export function registerHooks(runner) {
  Hooks.on('createCombatant', async (combatant) => {
    if (!runner.isWriter() || combatant.actor?.type !== 'hazard' || !combatant.token) return;
    if (shouldPromptForPlan(combatant.actor) && (await confirmReview(combatant.actor))) {
      await PlanPanel.open(combatant.actor);
    }
    // Before initiative the tracker would just be buried under initiative rolls; it is posted
    // when combat starts. A hazard added mid-fight (it just triggered) gets it right away.
    await runner.startHazard(combatant.token, { tracker: !!combatant.combat?.started });
    // Joining a running fight means it was just triggered; before that, combat start asks.
    if (combatant.combat?.started) await runner.offerTriggerReaction(combatant.token);
  });

  Hooks.on('combatStart', async (combat) => {
    if (!runner.isWriter()) return;
    const hazards = combat.combatants.filter((c) => c.actor?.type === 'hazard' && c.token);
    for (const c of hazards) await runner.startHazard(c.token);
    // After every tracker is up, so the prompts don't hold them back.
    for (const c of hazards) await runner.offerTriggerReaction(c.token);
  });

  Hooks.on('combatTurnChange', async (combat, prior, current) => {
    if (!runner.isWriter()) return;
    await endHazardTurn(combat, prior, current);
    await bumpTracker(runner, combat, prior, current);
    if (!isHazardTurn(combat)) {
      await startUntracked(runner, combat);
      return;
    }
    const state = getState(combat.combatant.token);
    if (state?.status === STATUS.DISABLED && game.settings.get(MODULE_ID, 'skipDisabledTurns')) {
      const isDisabledHazard = (c) =>
        c.actor?.type === 'hazard' && getState(c.token)?.status === STATUS.DISABLED;
      const allDisabled = combat.combatants.every(isDisabledHazard);
      if (shouldSkipTurn({ prior, current, isDisabledHazard: true, allDisabled })) {
        await combat.nextTurn();
        return;
      }
    }
    await postTurnCard(combat.combatant);
  });

  // Remaining hazard actions next to the hazard's name in the core tracker and PF2e HUD's tracker.
  // GMs can click the glyphs to spend/refund actions, same as on the turn card.
  const decorate = (root) => {
    // The GM's to know: players get no action count beside the hazard's name either.
    const pool = game.user.isGM ? currentHazardPool() : null;
    const record = pool?.record;
    const onSpend =
      game.user.isGM && record
        ? (index) =>
            record.setFlag(
              MODULE_ID,
              'spent',
              nextSpent(record.getFlag(MODULE_ID, 'spent') ?? 0, index),
            )
        : null;
    decorateCombatTracker(root, pool, onSpend);
  };
  const refreshTrackers = foundry.utils.debounce(() => decorate(document.body), 50);
  Hooks.on('renderApplicationV2', (app, html) => {
    if (html?.querySelector?.('li.combatant[data-combatant-id]')) decorate(html);
  });
  Hooks.on('updateChatMessage', (message) => {
    if (message.flags?.[MODULE_ID]?.kind === 'turn') refreshTrackers();
  });
  Hooks.on('updateToken', (tokenDoc, changes) => {
    if (changes.flags?.[MODULE_ID]) refreshTrackers();
  });
  Hooks.on('updateCombat', () => refreshTrackers());

  Hooks.on('createChatMessage', (message) => {
    runner.handleCheckMessage(message);
    // Count spent actions on the GM client that created the message (no dependency on which GM
    // is "active"); messages authored by players fall back to the active GM.
    const byGM = message.author?.isGM;
    if (byGM ? message.isAuthor : runner.isWriter()) spendFromMessage(message);
  });

  // The acting hazard's turn card lists its rolls: redraw it (locally, nothing is saved) when a
  // roll is posted or removed.
  const redrawTurnCard = foundry.utils.debounce(() => {
    const token = game.combat?.started ? game.combat.combatant?.token : null;
    const card = token?.actor?.type === 'hazard' ? currentTurnCard(token) : null;
    if (card?.id) ui.chat?.updateMessage?.(card);
  }, 100);
  Hooks.on('createChatMessage', (message) => {
    if (game.user.isGM && message.flags?.[MODULE_ID]?.kind !== 'turn') redrawTurnCard();
  });
  Hooks.on('deleteChatMessage', () => {
    if (game.user.isGM) redrawTurnCard();
  });

  Hooks.on('renderChatMessageHTML', (message, html) => {
    if (!game.user.isGM) {
      html.querySelectorAll('.hz-gm, .hz-gm-row').forEach((el) => el.remove());
      // How many successes a hazard needs, and how many actions it has, are the GM's to know.
      hideTrackerSecrets(html);
      // Respect pf2e's "show DCs to players" metagame setting (tracker content is rendered by the GM).
      if (game.pf2e?.settings?.metagame?.dcs === false) {
        html.querySelectorAll('.hz-dc').forEach((el) => el.remove());
      }
    }
    if (message.flags?.[MODULE_ID]?.kind === 'turn') {
      decorateTurnCard(html, {
        spent: message.getFlag(MODULE_ID, 'spent'),
        collapsed: message.getFlag(MODULE_ID, 'collapsed'),
      });
      // The card of the turn being taken also lists what the hazard has rolled so far.
      const uuid = html.querySelector('.hz-turn[data-token-uuid]')?.dataset.tokenUuid;
      const tokenDoc = game.user.isGM && uuid ? fromUuidSync(uuid) : null;
      if (tokenDoc?.actor && currentTurnCard(tokenDoc)?.id === message.id) {
        decorateTurnLog(html, turnLogRows(tokenDoc));
        decorateAttackStep(html, attackPenalty(tokenDoc));
      }
    }
    if (html.querySelector('.hazarder-card')) {
      html.addEventListener('click', (event) => onCardClick(runner, event));
    }
    // The stat block folds, and stays the way this GM last left it.
    for (const stats of html.querySelectorAll('details.hz-sheet')) {
      stats.open = game.settings.get(MODULE_ID, 'statsOpen');
      stats.addEventListener('toggle', () => {
        if (game.settings.get(MODULE_ID, 'statsOpen') !== stats.open) {
          game.settings.set(MODULE_ID, 'statsOpen', stats.open);
        }
      });
    }
    if (runner.isWriter()) {
      bindCandidatePicker(runner, message, html);
      // Only offer "apply later" for messages older than this session's live handling.
      if (Date.now() - (message.timestamp ?? 0) > 5000) bindApplyLater(runner, message, html);
    }
  });

  // pf2e actor sheets are AppV1 (ActorSheetPF2e extends foundry.appv1.sheets.ActorSheet, baseApplication
  // "ActorSheet"), so v14 still fires getActorSheetHeaderButtons via ApplicationV1#_callHooks.
  Hooks.on('getActorSheetHeaderButtons', (sheet, buttons) => {
    if (!game.user.isGM || sheet.actor?.type !== 'hazard') return;
    buttons.unshift({
      label: game.i18n.localize('PF2E_HAZARDER.Plan.HeaderButton'),
      class: 'hazarder-plan',
      icon: 'fa-solid fa-list-check',
      onclick: () => PlanPanel.open(sheet.actor),
    });
  });

  Hooks.on('renderTokenHUD', (hud, html) => decorateTokenHud(runner, hud, html));

  // Damage and repairs. A linked hazard's hit points live on the actor (every token of it on the
  // viewed scene follows); an unlinked token's live in its own delta.
  const hpChanged = (changes) => foundry.utils.hasProperty(changes, 'system.attributes.hp');
  Hooks.on('updateActor', async (actor, changes) => {
    if (!runner.isWriter() || actor.type !== 'hazard' || !hpChanged(changes)) return;
    const tokens = actor.isToken
      ? [actor.token]
      : (canvas.scene?.tokens?.filter((t) => t.actorLink && t.actorId === actor.id) ?? []);
    for (const t of tokens) if (t) await runner.handleHpChange(t);
  });
  Hooks.on('updateActorDelta', async (delta, changes) => {
    if (!runner.isWriter() || !hpChanged(changes)) return;
    const tokenDoc = delta.parent;
    if (tokenDoc?.actor?.type === 'hazard') await runner.handleHpChange(tokenDoc);
  });

  Hooks.on('updateActor', async (actor, changes) => {
    if (!runner.isWriter() || actor.type !== 'hazard') return;
    if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.plan`)) return;
    // The plan lives on the base actor; re-sync every token of it (linked or unlinked) in view.
    const base = baseActor(actor);
    const tokens = canvas.scene?.tokens?.filter((t) => t.actorId === base.id) ?? [];
    for (const t of tokens) {
      if (getState(t)) await runner.startHazard(t);
    }
  });
}
