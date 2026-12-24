import * as store from './stores/hazardStore.js';
import { HazardRunner, defaultCandidates } from './services/HazardRunner.js';
import { trackerShown } from './services/cardModes.js';
import { hazardSnapshot } from './services/hazardSnapshot.js';
import {
  disableEligibility,
  refreshTracker,
  rollDisable,
  upsertTracker,
} from './ui/TrackerCard.js';
import { confirmHpDisable, offerTriggerReaction, showTriggered } from './ui/TriggeredPrompt.js';
import { PlanPanel } from './ui/PlanPanel.js';
import { hazardPool, spendActions } from './ui/TurnCard.js';

export function createRunner() {
  return new HazardRunner({
    getCandidates: () => defaultCandidates(store),
    resolveToken: (id) =>
      canvas.scene?.tokens.get(id) ??
      game.combat?.combatants.find((c) => c.tokenId === id)?.token ??
      null,
    store,
    ui: {
      upsertTracker,
      refreshTracker,
      confirmHpDisable,
      showTriggered,
      offerTriggerReaction,
      notify: (t) => ui.notifications.info(t),
      warn: (t) => ui.notifications.warn(t),
    },
    isWriter: () => !!game.users.activeGM?.isSelf,
    now: () => game.time.worldTime,
  });
}

// Players only learn DCs when pf2e's metagame "show DCs" setting allows it.
const showDC = () => game.user.isGM || game.pf2e?.settings?.metagame?.dcs !== false;

// A hazard's checks are the GM's to know until the tracker is shown to players.
const mayKnow = (state) => game.user.isGM || trackerShown(state);

/**
 * The module's public API: `game.modules.get('pf2e-hazarder').api`.
 *
 * For other modules:
 * - `hazards()` — the hazards being tracked (in combat, or active on the viewed scene) and their open
 *   disable options; see `hazardSnapshot`. State lives on the token (`flags.pf2e-hazarder.state`),
 *   so an `updateToken` hook with that flag changed means "ask again". For players: only those whose
 *   disable tracker the GM shows them; `hazard` and `peek` give them the others without options.
 * - `hazard(tokenDoc)` — the same for one token, or null when it is not a tracked hazard.
 * - `peek(tokenDoc)` — the same for any hazard token, also one nobody has touched yet, with `started`
 *   (whether its state is stored). Nothing is saved or posted.
 * - `pool(tokenDoc)` — for the GM, on that hazard's turn: `{ total, spent, left, canSpend }`, else null.
 * - `spend(tokenDoc, actions)` — spend that many of its actions by hand; negative gives them back.
 * - `canAttempt(actor, option)` — `{ ok, reason, rank }` for one of those options.
 * - `rollDisable({ tokenUuid, instanceKey, disableId, actor, rollParams })` — roll it; the result is
 *   applied to the hazard by the active GM's client.
 */
export function buildApi(runner) {
  const snapshot = ({ tokenDoc, plan, state }) => {
    const seen = hazardSnapshot({ tokenDoc, plan, state, showDC: showDC() });
    return mayKnow(state) ? seen : { ...seen, options: [] };
  };
  return {
    runner,
    openPlan: (actor) => PlanPanel.open(actor),
    startHazard: (tokenDoc) => runner.startHazard(tokenDoc),
    hazards: () =>
      defaultCandidates(store)
        .filter(({ state }) => mayKnow(state))
        .map(snapshot),
    hazard: (tokenDoc) => {
      if (tokenDoc?.actor?.type !== 'hazard' || !store.getState(tokenDoc)) return null;
      const { plan } = store.getOrDraftPlan(tokenDoc.actor);
      return snapshot({ tokenDoc, plan, state: store.getOrCreateState(tokenDoc, plan) });
    },
    peek: (tokenDoc) => {
      if (tokenDoc?.actor?.type !== 'hazard') return null;
      const { plan } = store.getOrDraftPlan(tokenDoc.actor);
      const state = store.getOrCreateState(tokenDoc, plan);
      return { ...snapshot({ tokenDoc, plan, state }), started: !!store.getState(tokenDoc) };
    },
    pool: (tokenDoc) => (game.user.isGM ? hazardPool(tokenDoc) : null),
    spend: async (tokenDoc, actions = 1) =>
      game.user.isGM ? spendActions(tokenDoc, actions) : false,
    canAttempt: (actor, option) => {
      const { ok, reason, rank } = disableEligibility(actor, option);
      return { ok, reason, rank };
    },
    rollDisable,
  };
}
