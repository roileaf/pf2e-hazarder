import { MODULE_ID } from '../constants.js';

const chosen = (key, modes, fallback) => {
  const value = game.settings.get(MODULE_ID, key);
  return modes.includes(value) ? value : fallback;
};

/**
 * Who gets the disable tracker: 'gm' (only the GM until they show it), 'players' (everyone, right
 * away) or 'manual' (nothing is posted until the GM does).
 */
export const trackerMode = () => chosen('trackerCard', ['gm', 'players', 'manual'], 'gm');

/** How much of a hazard's turn is put in chat: 'full', 'short' (actions and Strikes) or 'off'. */
export const turnCardMode = () => chosen('turnCard', ['full', 'short', 'off'], 'full');

/** Whether players may see this hazard's tracker: what the GM chose for it, else the setting. */
export function trackerShown(state) {
  return state?.trackerShown ?? trackerMode() === 'players';
}

/** The GM posts the tracker by hand. With 'manual' that is for the players, unless it was hidden. */
export function postedByHand(state) {
  if (trackerMode() !== 'manual' || state.trackerShown != null) return state;
  return { ...state, trackerShown: true };
}
