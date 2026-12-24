import { STATE_VERSION } from '../../scripts/constants.js';
import { registerHooks } from '../../scripts/hooks/registration.js';
import { renderHazardInfo } from '../../scripts/ui/HazardInfo.js';

jest.mock('../../scripts/ui/PlanPanel.js', () => ({ PlanPanel: { open: jest.fn() } }));
jest.mock('../../scripts/ui/TriggeredPrompt.js', () => ({}));

const original = game.settings;
let hooks;
let settings;
let runner;
let combat;
let flags;
let removed;

const PC = { round: 1, turn: 0, combatantId: 'pc' };
const HAZARD = { round: 1, turn: 1, combatantId: 'hz' };
const PC2 = { round: 1, turn: 2, combatantId: 'pc2' };

beforeEach(() => {
  settings = { trackerCard: 'gm', endOfTurnAbilities: false };
  game.settings = { get: (_m, key) => settings[key] ?? null };
  flags = {
    state: { version: STATE_VERSION, status: 'active', instances: [] },
    trackerMessageId: 'm0',
  };
  removed = jest.fn();
  // The tracker, buried under other messages.
  const contents = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, delete: removed }));
  game.messages = { contents, get: (id) => contents.find((m) => m.id === id) };
  const token = { id: 't1', getFlag: (_s, key) => flags[key] };
  const pc = { id: 'pc', actor: { type: 'character' }, token: {} };
  const combatants = new Map([
    ['pc', pc],
    ['hz', { id: 'hz', actor: { type: 'hazard' }, token }],
    ['pc2', { ...pc, id: 'pc2' }],
  ]);
  combat = { combatant: pc, combatants: { get: (id) => combatants.get(id) } };
  combat.combatants[Symbol.iterator] = () => combatants.values();
  hooks = {};
  global.Hooks = { on: (name, fn) => (hooks[name] = fn) };
  global.foundry = { utils: { debounce: (fn) => fn } };
  runner = { isWriter: () => true, startHazard: jest.fn() };
  registerHooks(runner);
});

afterEach(() => {
  game.settings = original;
  delete game.messages;
  delete global.Hooks;
  delete global.foundry;
});

const pass = (prior, current) => hooks.combatTurnChange(combat, prior, current);

test('a tracker only the GM sees never comes back by itself', async () => {
  await pass(HAZARD, PC2);
  await pass(PC2, { ...PC, round: 2 });
  expect(removed).not.toHaveBeenCalled();
  expect(runner.startHazard).not.toHaveBeenCalled();
});

test('one players are shown comes back after the hazard turn, not after others', async () => {
  flags.state.trackerShown = true;
  await pass(PC2, { ...PC, round: 2 });
  expect(runner.startHazard).not.toHaveBeenCalled();
  await pass(HAZARD, PC2);
  expect(removed).toHaveBeenCalledTimes(1);
  expect(runner.startHazard).toHaveBeenCalledTimes(1);
});

test('not when the GM rewinds, or posts trackers by hand', async () => {
  flags.state.trackerShown = true;
  await pass(HAZARD, PC);
  settings.trackerCard = 'manual';
  await pass(HAZARD, PC2);
  expect(runner.startHazard).not.toHaveBeenCalled();
});

test('a hazard not tracked yet is still started', async () => {
  delete flags.state;
  await pass(PC, PC2);
  expect(runner.startHazard).toHaveBeenCalledTimes(1);
});

test('the stat block is left out when defenses are turned off', async () => {
  settings.showDefenses = false;
  expect(await renderHazardInfo({ system: {} })).toBe('');
});
