import { aimContext, bonusOf, strikeRange, tokenArt } from '../../scripts/ui/aimView.js';

const spear = {
  id: 'm1',
  name: 'Spear',
  item: { system: { traits: { value: ['reach-10'] } } },
  variants: ['Strike +14', '+9 (MAP -5)', '+4 (MAP -10)'],
};
const barb = { id: 'm2', name: 'Barb', item: {}, variants: ['Strike +12'] };
const targets = [
  { id: 'a', name: 'Amiri' },
  { id: 'e', name: 'Ezren' },
];
const onTurn = (attacks) => ({ onTurn: true, step: Math.min(2, attacks), attacks, rule: 'normal' });

test('bonusOf keeps the bonus only', () => {
  expect(spear.variants.map(bonusOf)).toEqual(['+14', '+9', '+4']);
});

test('strikeRange trusts explicit reach and range, never the default', () => {
  expect(strikeRange(spear.item)).toBe(10);
  expect(strikeRange({ system: { traits: { value: ['reach'] } } })).toBe(10);
  expect(strikeRange({ range: { increment: 30, max: 180 } })).toBe(180);
  expect(strikeRange({ system: { traits: { value: [] } } })).toBeNull();
});

test('tokenArt uses the scale on the map, and the portrait for a video', () => {
  expect(tokenArt({ texture: { src: 'a.webp', scaleX: -1.3 } })).toEqual({
    img: 'a.webp',
    scale: 1.3,
  });
  expect(tokenArt({ texture: { src: 'a.webp', scaleX: 4 } }).scale).toBe(1.5);
  expect(tokenArt({ texture: { src: 'a.webm' }, actor: { img: 'p.webp' } }).img).toBe('p.webp');
});

describe('aimContext', () => {
  test('marks the clicked step and the one that fits the Strikes made', () => {
    const { steps, attacks } = aimContext({
      strikes: [spear],
      strikeId: 'm1',
      variant: 0,
      targets,
      penalty: onTurn(1),
    });
    expect(steps.map((s) => [s.label, s.chosen, s.current])).toEqual([
      ['Strike +14', true, false],
      ['+9 (MAP -5)', false, true],
      ['+4 (MAP -10)', false, false],
    ]);
    expect(attacks).toBe(1);
  });

  test('no penalty row off turn, for a single button, or when the hazard takes none', () => {
    const row = (strike, penalty, variant = 0) =>
      aimContext({ strikes: [strike], strikeId: strike.id, variant, targets, penalty }).steps;
    expect(row(spear, { onTurn: false, step: null })).toBeNull();
    expect(row(barb, onTurn(1))).toBeNull();
    const none = { onTurn: true, step: 0, attacks: 2, rule: 'none' };
    expect(row(spear, none)).toBeNull();
    // A penalised button was clicked all the same: show it, with the first marked as fitting.
    expect(row(spear, none, 1).map((s) => s.current)).toEqual([true, false, false]);
  });

  test('distance, out of range and already attacked', () => {
    const ctx = aimContext({
      strikes: [spear, barb],
      strikeId: 'm1',
      targets,
      attacked: new Set(['a']),
      distance: (id) => ({ a: 5, e: 25 })[id],
    });
    expect(ctx.targets.map((t) => [t.distance, t.far, t.done])).toEqual([
      ['5 ft', false, true],
      ['25 ft', true, false],
    ]);
    expect(ctx.strikes.map((s) => s.chosen)).toEqual([true, false]);
    const unknown = aimContext({ strikes: [barb], strikeId: 'm2', targets, distance: () => 90 });
    expect(unknown.targets.some((t) => t.far)).toBe(false);
  });
});
