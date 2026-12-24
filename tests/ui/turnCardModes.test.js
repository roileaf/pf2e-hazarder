import { buildTurnView } from '../../scripts/ui/turnView.js';
import { hazardPool, postTurnCard, spendActions } from '../../scripts/ui/TurnCard.js';

jest.mock('../../scripts/ui/TriggeredPrompt.js', () => ({}));

const plan = {
  version: 1,
  confirmed: true,
  actionsPerTurn: 3,
  routineItemIds: ['s', 'a', 'p', 'r'],
  components: [{ id: 'c1', name: 'x', count: 1, disables: [] }],
};

test('the short card keeps the actions and Strikes', () => {
  const view = buildTurnView({
    name: 'Gate',
    plan,
    state: { instances: [{ componentId: 'c1', index: 0, disabled: false }] },
    routineHtml: '<p>text</p>',
    outcomesHtml: '<p>more</p>',
    traits: ['magical'],
    short: true,
    items: [
      { id: 's', name: 'Blade', strike: { variants: ['+10'], hasDamage: true } },
      { id: 'a', name: 'Spin', cost: '1' },
      { id: 'p', name: 'Aura', passive: true },
      { id: 'r', name: 'Snap', cost: 'R', reaction: true },
    ],
  });
  expect(view).toMatchObject({ short: true, total: 3, traits: [], outcomesHtml: null });
  expect(view.strikes.map((s) => s.id)).toEqual(['s']);
  expect(view.items.map((i) => i.id)).toEqual(['a']);
});

test('without a turn card the actions are counted on the token, afresh each turn', async () => {
  const original = game.settings;
  game.settings = { get: (_m, key) => (key === 'turnCard' ? 'off' : null) };
  const flags = {};
  const token = {
    id: 't1',
    uuid: 'T',
    actor: { type: 'hazard', getFlag: () => plan },
    getFlag: (_scope, key) => flags[key],
    setFlag: async (_scope, key, value) => {
      flags[key] = value;
    },
  };
  const combatant = { id: 'cb', token, actor: token.actor };
  game.combat = { started: true, round: 1, turn: 0, combatant };
  game.messages = new Map();
  global.ChatMessage = { create: jest.fn() };
  try {
    expect(await postTurnCard(combatant)).toBeNull();
    expect(ChatMessage.create).not.toHaveBeenCalled();
    expect(await spendActions(token, 2)).toBe(true);
    expect(hazardPool(token)).toEqual({ total: 3, spent: 2, left: 1, canSpend: true });
    game.combat.round = 2;
    expect(hazardPool(token).spent).toBe(0);
    await postTurnCard(combatant);
    expect(hazardPool(token)).toMatchObject({ spent: 0, canSpend: true });
  } finally {
    game.settings = original;
    delete game.combat;
    delete game.messages;
    delete global.ChatMessage;
  }
});
