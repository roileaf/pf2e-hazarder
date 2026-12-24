import { stripHtml } from '../parser/inline.js';

/**
 * How a hazard's own text treats its multiple attack penalty:
 * - `none`: "The trap doesn't take a multiple attack penalty."
 * - `depends`: "…only if it targets the same creature more than once", "each has its own…".
 * - `normal`: it says nothing, so the usual rules apply.
 */
export function penaltyRule(...texts) {
  const text = stripHtml(texts.filter(Boolean).join(' ')).toLowerCase();
  const sentence = text.split(/(?<=[.!?])\s+/).find((s) => s.includes('multiple attack penalty'));
  if (!sentence) return 'normal';
  if (/\bonly (if|when)\b|\bseparate\b|\bown\b|same creature/.test(sentence)) return 'depends';
  return /\b(no|not|without|ignores?)\b|n[’']t\b/.test(sentence) ? 'none' : 'depends';
}

/** Which attack button fits after `attacks` Strikes (0, 1 or 2), or null when the text decides. */
export function penaltyStep(attacks, rule) {
  if (rule === 'depends') return null;
  return rule === 'none' ? 0 : Math.min(2, attacks);
}
