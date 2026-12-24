/** "+9 (MAP -5)" and "Strike +14" → "+9" and "+14": the bonus alone. */
export const bonusOf = (label) =>
  String(label ?? '').match(/[+\-−]\d+/)?.[0] ?? String(label ?? '');

/**
 * How far a Strike can go, in feet, as far as its data says. Most hazards describe their reach in
 * prose and leave the data at its default, so a plain melee Strike has none: null, not 5.
 */
export function strikeRange(item) {
  const max = item?.range?.max ?? item?.system?.range?.max;
  if (max) return max;
  const reach = (item?.system?.traits?.value ?? []).find((t) => /^reach(-\d+)?$/.test(t));
  if (!reach) return null;
  return reach === 'reach' ? 10 : Number(reach.slice('reach-'.length));
}

/** Token art as it looks on the map: tokens drawn larger than their space are larger here too. */
export function tokenArt(tokenDoc) {
  const src = tokenDoc?.texture?.src ?? tokenDoc?.actor?.img ?? '';
  const video = /\.(webm|mp4|m4v|ogv)(\?|$)/i.test(src);
  const scale = Math.abs(Number(tokenDoc?.texture?.scaleX) || 1);
  return {
    img: video ? (tokenDoc?.actor?.img ?? src) : src,
    scale: video ? 1 : Math.min(1.5, Math.max(1, scale)),
  };
}

/**
 * Context for templates/aim-window.hbs.
 * `strikes`: `{ id, name, item, variants: [label] }`; `strikeId` and `variant` are what is chosen.
 * `targets`: `{ id, name, img, scale }` in order; `distance(id, reach)` in feet or null.
 * `penalty`: `{ onTurn, step, attacks, rule }` (see `attackPenalty`). Its row is left out when the
 * penalty can't matter: one attack button, a hazard that takes none, or a Strike on another's turn.
 */
export function aimContext({
  strikes,
  strikeId,
  variant = 0,
  targets,
  attacked = new Set(),
  penalty = {},
  distance = () => null,
  units = 'ft',
  later = false,
}) {
  const strike = strikes.find((s) => s.id === strikeId) ?? strikes[0];
  const range = strikeRange(strike.item);
  const applies = !!penalty.onTurn && penalty.rule !== 'none';
  const showSteps = strike.variants.length > 1 && (applies || variant > 0);
  return {
    strikes:
      strikes.length > 1
        ? strikes.map((s) => ({
            id: s.id,
            name: s.name,
            bonus: bonusOf(s.variants[0]),
            chosen: s.id === strike.id,
          }))
        : null,
    steps: showSteps
      ? strike.variants.map((label, index) => ({
          index,
          label,
          chosen: index === variant,
          current: !!penalty.onTurn && index === penalty.step,
        }))
      : null,
    attacks: penalty.attacks ?? 0,
    targets: targets.map((t) => {
      const feet = distance(t.id, range);
      const known = Number.isFinite(feet);
      return {
        ...t,
        done: attacked.has(t.id),
        distance: known ? `${Math.round(feet)} ${units}` : null,
        far: known && range != null && feet > range,
      };
    }),
    later,
  };
}
