import { penaltyRule, penaltyStep } from '../../scripts/services/attackPenalty.js';

describe('penaltyRule', () => {
  test.each([
    ["<p>The trap doesn't take a multiple attack penalty.</p>", 'none'],
    ['It does not take a multiple attack penalty.', 'none'],
    ['This hazard takes no multiple attack penalty.', 'none'],
    ['The haunt doesn’t apply a multiple attack penalty.', 'none'],
    ['Each has its own separate multiple attack penalty.', 'depends'],
    [
      'The haunt takes the multiple attack penalty only if it targets the same creature more than once on a turn.',
      'depends',
    ],
    ["The trap can't move. It makes a Strike.", 'normal'],
    ["The blades can't be grabbed. The trap takes a multiple attack penalty.", 'depends'],
  ])('%s → %s', (text, rule) => expect(penaltyRule(null, text)).toBe(rule));

  test('no text at all', () => expect(penaltyRule(undefined, null)).toBe('normal'));
});

test('penaltyStep counts Strikes up to the third', () => {
  expect([0, 1, 2, 5].map((n) => penaltyStep(n, 'normal'))).toEqual([0, 1, 2, 2]);
  expect(penaltyStep(2, 'none')).toBe(0);
  expect(penaltyStep(2, 'depends')).toBeNull();
});
