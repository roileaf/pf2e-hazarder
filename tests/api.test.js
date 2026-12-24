import { buildApi } from '../scripts/api.js';
import { createInitialState } from '../scripts/services/RulesEngine.js';

jest.mock('../scripts/ui/PlanPanel.js', () => ({ PlanPanel: { open: jest.fn() } }));
jest.mock('../scripts/ui/TriggeredPrompt.js', () => ({}));

const plan = {
  version: 1,
  confirmed: true,
  actionsPerTurn: 3,
  components: [
    {
      id: 'c1',
      name: 'lock',
      count: 2,
      actionsEach: 1,
      disables: [{ id: 'd1', skill: 'thievery', dc: 20 }],
    },
  ],
};

function hazardToken({ state = null, type = 'hazard' } = {}) {
  const flags = { state, turnMessageId: 'm1' };
  return {
    id: 't1',
    uuid: 'Scene.s.Token.t1',
    name: 'Gate',
    actor: { type, getFlag: () => plan },
    getFlag: (_scope, key) => flags[key],
    setFlag: jest.fn(),
  };
}

function takeTurn(tokenDoc, { spent = 0, card = true } = {}) {
  const flags = { round: 1, turn: 0, spent };
  const message = {
    id: 'm1',
    getFlag: (_scope, key) => flags[key],
    setFlag: jest.fn(async (_scope, key, value) => {
      flags[key] = value;
    }),
  };
  game.combat = { started: true, round: 1, turn: 0, combatant: { id: 'cb1', token: tokenDoc } };
  game.messages = new Map(card ? [['m1', message]] : []);
  return message;
}

const api = buildApi({});

afterEach(() => {
  delete game.combat;
  delete game.messages;
  game.user.isGM = true;
});

describe('peek', () => {
  test('lists the options of a hazard nobody has touched, and saves nothing', () => {
    const tokenDoc = hazardToken();
    expect(api.hazard(tokenDoc)).toBeNull();
    const seen = api.peek(tokenDoc);
    expect(seen).toMatchObject({ status: 'armed', started: false, disabled: false });
    expect(seen.options.map((o) => o.instanceKey)).toEqual(['c1:0', 'c1:1']);
    expect(tokenDoc.setFlag).not.toHaveBeenCalled();
  });

  test('says when it is tracked, and follows its state', () => {
    const state = createInitialState(plan);
    state.instances[0].disabled = true;
    expect(api.peek(hazardToken({ state }))).toMatchObject({
      started: true,
      options: [{ instanceKey: 'c1:1' }],
    });
  });

  test('is null for anything but a hazard', () => {
    expect(api.peek(hazardToken({ type: 'npc' }))).toBeNull();
    expect(api.peek(null)).toBeNull();
  });
});

describe('pool and spend', () => {
  test('counts the turn being taken', async () => {
    const tokenDoc = hazardToken();
    const message = takeTurn(tokenDoc, { spent: 1 });
    expect(api.pool(tokenDoc)).toEqual({ total: 3, spent: 1, left: 2, canSpend: true });
    expect(await api.spend(tokenDoc)).toBe(true);
    expect(message.setFlag).toHaveBeenLastCalledWith('pf2e-hazarder', 'spent', 2);
    expect(await api.spend(tokenDoc, 5)).toBe(true);
    expect(api.pool(tokenDoc).left).toBe(0);
    expect(await api.spend(tokenDoc)).toBe(false);
    expect(await api.spend(tokenDoc, -1)).toBe(true);
    expect(api.pool(tokenDoc).left).toBe(1);
  });

  test('two at once both count', async () => {
    const tokenDoc = hazardToken();
    takeTurn(tokenDoc);
    await Promise.all([api.spend(tokenDoc), api.spend(tokenDoc)]);
    expect(api.pool(tokenDoc).spent).toBe(2);
  });

  test('never shows more spent than there is once parts are disabled', () => {
    const state = createInitialState(plan);
    state.instances[0].disabled = true;
    const tokenDoc = hazardToken({ state });
    takeTurn(tokenDoc, { spent: 3 });
    expect(api.pool(tokenDoc)).toMatchObject({ total: 2, spent: 2, left: 0 });
  });

  test('is null off its turn and for players, and needs a turn card to spend', async () => {
    const tokenDoc = hazardToken();
    expect(api.pool(tokenDoc)).toBeNull();
    takeTurn({ ...hazardToken(), uuid: 'Scene.s.Token.other' });
    expect(api.pool(tokenDoc)).toBeNull();
    takeTurn(tokenDoc, { card: false });
    expect(api.pool(tokenDoc)).toMatchObject({ left: 3, canSpend: false });
    expect(await api.spend(tokenDoc)).toBe(false);
    takeTurn(tokenDoc);
    game.user.isGM = false;
    expect(api.pool(tokenDoc)).toBeNull();
    expect(await api.spend(tokenDoc)).toBe(false);
  });
});
