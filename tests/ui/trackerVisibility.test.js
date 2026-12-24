import { buildApi } from '../../scripts/api.js';
import { HazardRunner } from '../../scripts/services/HazardRunner.js';
import * as store from '../../scripts/stores/hazardStore.js';
import { upsertTracker } from '../../scripts/ui/TrackerCard.js';

jest.mock('../../scripts/ui/PlanPanel.js', () => ({ PlanPanel: { open: jest.fn() } }));
jest.mock('../../scripts/ui/TriggeredPrompt.js', () => ({}));
jest.mock('../../scripts/ui/HazardInfo.js', () => ({ renderHazardInfo: async () => '' }));

const plan = {
  version: 1,
  confirmed: true,
  components: [
    { id: 'c1', name: 'lock', count: 1, disables: [{ id: 'd1', skill: 'thievery', dc: 20 }] },
  ],
};
const original = game.settings;
let mode;
let messages;
let runner;
let tokenDoc;

beforeEach(() => {
  mode = 'gm';
  messages = new Map();
  Object.defineProperty(messages, 'contents', { get: () => [...messages.values()] });
  game.settings = { get: (_m, key) => (key === 'trackerCard' ? mode : null) };
  game.messages = messages;
  const users = [
    { id: 'gm1', isGM: true },
    { id: 'p1', isGM: false },
  ];
  users.activeGM = { isSelf: true };
  game.users = users;
  let next = 1;
  global.ChatMessage = {
    getSpeaker: () => ({}),
    create: async (data) => {
      const message = {
        id: `m${next++}`,
        ...data,
        update: async (changes) => Object.assign(message, changes),
        delete: async () => messages.delete(message.id),
      };
      messages.set(message.id, message);
      return message;
    },
  };
  global.foundry = {
    applications: {
      handlebars: { renderTemplate: async (_t, view) => `shown:${view.shown}` },
      ux: { TextEditor: { implementation: { enrichHTML: async (t) => t } } },
    },
  };
  const flags = {};
  tokenDoc = {
    id: 't1',
    uuid: 'Scene.s.Token.t1',
    name: 'Gate',
    actor: { type: 'hazard', getFlag: () => plan },
    getFlag: (_scope, key) => flags[key],
    setFlag: async (_scope, key, value) => {
      flags[key] = value;
    },
  };
  runner = new HazardRunner({ store, ui: { upsertTracker }, isWriter: () => true, now: () => 0 });
});

afterEach(() => {
  game.settings = original;
  game.users = { activeGM: { isSelf: true } };
  game.user.isGM = true;
  delete game.messages;
  delete game.combat;
  delete global.canvas;
  delete global.ChatMessage;
  delete global.foundry;
});

const seenBy = () => messages.contents.map((m) => (m.whisper.length ? m.whisper.join() : 'all'));

test('the tracker goes to the GM until it is shown, and a reset hides it again', async () => {
  await runner.startHazard(tokenDoc);
  expect(seenBy()).toEqual(['gm1']);
  await runner.setTrackerShown(tokenDoc, true);
  expect(seenBy()).toEqual(['all']);
  expect(messages.contents[0].content).toBe('shown:true');
  await runner.startHazard(tokenDoc);
  await runner.undo(tokenDoc);
  expect(seenBy()).toEqual(['all']);
  await runner.setTrackerShown(tokenDoc, false);
  expect(seenBy()).toEqual(['gm1']);
  await runner.setTrackerShown(tokenDoc, true);
  await runner.reset(tokenDoc);
  expect(seenBy()).toEqual(['gm1']);
});

test('posting it from the token still leaves showing it to the GM', async () => {
  await runner.showTracker(tokenDoc);
  expect(seenBy()).toEqual(['gm1']);
});

test('shown right away, unless the GM hides this one', async () => {
  mode = 'players';
  await runner.startHazard(tokenDoc);
  expect(seenBy()).toEqual(['all']);
  await runner.setTrackerShown(tokenDoc, false);
  await runner.startHazard(tokenDoc);
  expect(seenBy()).toEqual(['gm1']);
});

test('by hand: nothing by itself, for everyone once the GM posts it, and kept up to date', async () => {
  mode = 'manual';
  await runner.startHazard(tokenDoc);
  await runner.apply(tokenDoc, { instanceKey: 'c1:0', disableId: 'd1', degree: 1 });
  expect(seenBy()).toEqual([]);
  await runner.showTracker(tokenDoc);
  expect(seenBy()).toEqual(['all']);
  await runner.startHazard(tokenDoc);
  expect(seenBy()).toEqual(['all']);
});

test('the setting changes: the tracker in chat follows', async () => {
  mode = 'players';
  await runner.startHazard(tokenDoc);
  mode = 'gm';
  await runner.startHazard(tokenDoc);
  expect(seenBy()).toEqual(['gm1']);
});

test('players learn the checks from the API only once the tracker is shown', async () => {
  global.canvas = { scene: { tokens: [tokenDoc] } };
  const api = buildApi(runner);
  await runner.startHazard(tokenDoc);
  expect(api.hazards()).toHaveLength(1);
  game.user.isGM = false;
  expect(api.hazards()).toEqual([]);
  expect(api.peek(tokenDoc)).toMatchObject({ status: 'active', options: [] });
  await runner.setTrackerShown(tokenDoc, true);
  expect(api.hazards()[0].options).toHaveLength(1);
});
