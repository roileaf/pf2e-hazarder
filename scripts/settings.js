import { MODULE_ID } from './constants.js';

export function registerSettings() {
  const common = { scope: 'world', config: true, type: Boolean };
  game.settings.register(MODULE_ID, 'trackerCard', {
    scope: 'world',
    config: true,
    type: String,
    name: 'PF2E_HAZARDER.Settings.TrackerCard.Name',
    hint: 'PF2E_HAZARDER.Settings.TrackerCard.Hint',
    choices: {
      gm: 'PF2E_HAZARDER.Settings.TrackerCard.Gm',
      players: 'PF2E_HAZARDER.Settings.TrackerCard.Players',
      manual: 'PF2E_HAZARDER.Settings.TrackerCard.Manual',
    },
    default: 'gm',
  });
  game.settings.register(MODULE_ID, 'turnCard', {
    scope: 'world',
    config: true,
    type: String,
    name: 'PF2E_HAZARDER.Settings.TurnCard.Name',
    hint: 'PF2E_HAZARDER.Settings.TurnCard.Hint',
    choices: {
      full: 'PF2E_HAZARDER.Settings.TurnCard.Full',
      short: 'PF2E_HAZARDER.Settings.TurnCard.Short',
      off: 'PF2E_HAZARDER.Settings.TurnCard.Off',
    },
    default: 'full',
  });
  game.settings.register(MODULE_ID, 'showDefenses', {
    ...common,
    name: 'PF2E_HAZARDER.Settings.ShowDefenses.Name',
    hint: 'PF2E_HAZARDER.Settings.ShowDefenses.Hint',
    default: true,
  });
  game.settings.register(MODULE_ID, 'publicFlavorCard', {
    ...common,
    name: 'PF2E_HAZARDER.Settings.PublicFlavorCard.Name',
    hint: 'PF2E_HAZARDER.Settings.PublicFlavorCard.Hint',
    default: false,
  });
  game.settings.register(MODULE_ID, 'skipDisabledTurns', {
    ...common,
    name: 'PF2E_HAZARDER.Settings.SkipDisabledTurns.Name',
    hint: 'PF2E_HAZARDER.Settings.SkipDisabledTurns.Hint',
    default: true,
  });
  game.settings.register(MODULE_ID, 'removeDisabledFromCombat', {
    ...common,
    name: 'PF2E_HAZARDER.Settings.RemoveDisabled.Name',
    hint: 'PF2E_HAZARDER.Settings.RemoveDisabled.Hint',
    default: false,
  });
  game.settings.register(MODULE_ID, 'triggerReaction', {
    scope: 'world',
    config: true,
    type: String,
    name: 'PF2E_HAZARDER.Settings.TriggerReaction.Name',
    hint: 'PF2E_HAZARDER.Settings.TriggerReaction.Hint',
    choices: {
      ask: 'PF2E_HAZARDER.Settings.TriggerReaction.Ask',
      always: 'PF2E_HAZARDER.Settings.TriggerReaction.Always',
      never: 'PF2E_HAZARDER.Settings.TriggerReaction.Never',
    },
    default: 'ask',
  });
  game.settings.register(MODULE_ID, 'enforceProficiency', {
    ...common,
    name: 'PF2E_HAZARDER.Settings.EnforceProficiency.Name',
    hint: 'PF2E_HAZARDER.Settings.EnforceProficiency.Hint',
    default: true,
  });
  game.settings.register(MODULE_ID, 'endOfTurnAbilities', {
    ...common,
    name: 'PF2E_HAZARDER.Settings.EndOfTurnAbilities.Name',
    hint: 'PF2E_HAZARDER.Settings.EndOfTurnAbilities.Hint',
    default: true,
  });
  // Whether the GM keeps the stat block on hazard cards unfolded.
  game.settings.register(MODULE_ID, 'statsOpen', {
    scope: 'client',
    config: false,
    type: Boolean,
    default: true,
  });
  game.settings.register(MODULE_ID, 'debug', {
    scope: 'client',
    config: true,
    type: Boolean,
    name: 'PF2E_HAZARDER.Settings.Debug.Name',
    hint: 'PF2E_HAZARDER.Settings.Debug.Hint',
    default: false,
  });
}
