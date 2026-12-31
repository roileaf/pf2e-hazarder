import { DEFAULT_ATTEMPT_ACTIONS, DEGREE, STATE_VERSION, STATUS } from '../constants.js';

export const instanceKey = (componentId, index) => `${componentId}:${index}`;
const keyOf = (inst) => instanceKey(inst.componentId, inst.index);
const clone = (v) => structuredClone(v);
const needOf = (disable) => disable.successesNeeded ?? 1;
const findComponent = (plan, componentId) => plan.components.find((c) => c.id === componentId);
const findDisable = (plan, componentId, disableId) =>
  findComponent(plan, componentId)?.disables.find((d) => d.id === disableId);

/** Actions one attempt at `disable` takes; 2 when the plan doesn't say. */
export const disableActions = (disable) => {
  const n = Number(disable?.actions);
  return Number.isInteger(n) && n >= 1 ? n : DEFAULT_ATTEMPT_ACTIONS;
};

/** Successes needed in "any combination" mode, or null when each option counts on its own. */
export const sharedNeed = (component) => {
  const n = component?.sharedSuccesses;
  return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * The options that earn successes together with `disable`, and how many they need between them:
 * every option in "any combination" mode, the options sharing its `group`, or just itself.
 */
export function poolOf(component, disable) {
  const shared = sharedNeed(component);
  if (shared != null) return { members: component.disables, need: shared };
  if (!disable.group) return { members: [disable], need: needOf(disable) };
  return {
    members: component.disables.filter((d) => d.group === disable.group),
    need: needOf(disable),
  };
}

export const poolTotal = (members, progress) =>
  members.reduce((sum, d) => sum + (progress?.[d.id] ?? 0), 0);

/** Highest progress `disableId` may hold on an instance with this `progress`. */
export function optionCap(component, progress, disableId) {
  const disable = component.disables.find((d) => d.id === disableId);
  if (!disable) return 1;
  const { members, need } = poolOf(component, disable);
  return (progress?.[disableId] ?? 0) + Math.max(0, need - poolTotal(members, progress));
}

/** Whether `progress` disables an instance of `component`. */
export function meetsDisable(component, progress) {
  return (component.disables ?? []).some((d) => {
    const { members, need } = poolOf(component, d);
    return poolTotal(members, progress) >= need;
  });
}

function freshProgress(component) {
  return Object.fromEntries((component.disables ?? []).map((d) => [d.id, 0]));
}

function buildInstances(plan) {
  const out = [];
  for (const c of plan.components ?? []) {
    for (let index = 0; index < (c.count ?? 1); index++) {
      out.push({ componentId: c.id, index, progress: freshProgress(c), disabled: false });
    }
  }
  return out;
}

// Instances of components with no disable options cannot be disabled by checks, so they do not
// count toward "all disabled" — unless no component has any, in which case every instance counts.
function allDisabled(state, plan) {
  const disableable = new Set(
    (plan?.components ?? []).filter((c) => c.disables?.length).map((c) => c.id),
  );
  const counted = disableable.size
    ? state.instances.filter((i) => disableable.has(i.componentId))
    : state.instances;
  return counted.length > 0 && counted.every((i) => i.disabled);
}

// Mutates and returns `state`: status is derived from the instance flags.
function normalize(state, plan) {
  if (allDisabled(state, plan)) state.status = STATUS.DISABLED;
  else if (state.status === STATUS.DISABLED) state.status = STATUS.ACTIVE;
  return state;
}

export function createInitialState(plan) {
  return {
    version: STATE_VERSION,
    status: STATUS.ARMED,
    instances: buildInstances(plan),
    history: [],
    // Written out, not left absent: saving state merges into the token flag, so a reset must
    // overwrite the old value.
    triggerPosted: false,
    // Whether the GM shows players the disable tracker; null leaves it to the setting.
    trackerShown: null,
  };
}

export function syncStateToPlan(state, plan) {
  const next = clone(state);
  const old = new Map(state.instances.map((i) => [keyOf(i), i]));
  next.instances = buildInstances(plan).map((fresh) => {
    const prev = old.get(keyOf(fresh));
    if (!prev) return fresh;
    const progress = { ...fresh.progress };
    const comp = findComponent(plan, fresh.componentId);
    for (const d of comp?.disables ?? []) {
      progress[d.id] = Math.min(
        optionCap(comp, { ...progress, [d.id]: 0 }, d.id),
        prev.progress?.[d.id] ?? 0,
      );
    }
    return { ...fresh, progress, disabled: prev.disabled };
  });
  return normalize(next, plan);
}

export function activate(state) {
  if (state.status === STATUS.DISABLED) return state;
  return { ...clone(state), status: STATUS.ACTIVE };
}

// Reverts one history entry in place. `plan` is needed to recompute disabled flags.
function revertEntry(state, plan, entry) {
  if (entry.kind === 'reset') {
    state.instances = clone(entry.snapshot.instances);
    state.status = entry.snapshot.status;
    return;
  }
  const inst = state.instances.find((i) => keyOf(i) === entry.instanceKey);
  if (inst) {
    if (entry.kind === 'result') {
      if (entry.delta)
        inst.progress[entry.disableId] = Math.max(
          0,
          (inst.progress[entry.disableId] ?? 0) - entry.delta,
        );
      if (entry.disabledSet) {
        if (!meetsDisable(findComponent(plan, inst.componentId), inst.progress))
          inst.disabled = false;
      }
    } else {
      if (entry.disableId && entry.progressDelta) {
        inst.progress[entry.disableId] = Math.max(
          0,
          (inst.progress[entry.disableId] ?? 0) - entry.progressDelta,
        );
      }
      if (entry.disabledChange) inst.disabled = entry.disabledChange.from;
    }
  }
  if (entry.statusChange && state.status === entry.statusChange.to)
    state.status = entry.statusChange.from;
}

export function applyResult(state, plan, r) {
  const next = clone(state);
  let reverted = false;
  if (r.isReroll) {
    const idx = next.history.findLastIndex(
      (h) =>
        h.kind === 'result' &&
        h.instanceKey === r.instanceKey &&
        h.actorUuid === r.actorUuid &&
        h.disableId === r.disableId,
    );
    if (idx !== -1) {
      const [entry] = next.history.splice(idx, 1);
      revertEntry(next, plan, entry);
      normalize(next, plan);
      reverted = true;
    }
  }
  const base = reverted ? next : state;
  const inst = next.instances.find((i) => keyOf(i) === r.instanceKey);
  if (!inst)
    return {
      state: base,
      events: [{ type: 'ignored', reason: 'unknown-instance', instanceKey: r.instanceKey }],
    };
  if (inst.disabled) {
    return {
      state: base,
      events: [{ type: 'ignored', reason: 'instance-disabled', instanceKey: r.instanceKey }],
    };
  }
  const disable = findDisable(plan, inst.componentId, r.disableId);
  if (!disable)
    return {
      state: base,
      events: [{ type: 'ignored', reason: 'unknown-disable', instanceKey: r.instanceKey }],
    };

  // An under-ranked roller may not attempt this option at all: the check counts for nothing.
  if (disable.minRank && r.rank != null && r.rank < disable.minRank) {
    return {
      state: base,
      events: [
        {
          type: 'ignored',
          reason: 'rank-too-low',
          instanceKey: r.instanceKey,
          disableId: r.disableId,
          minRank: disable.minRank,
          rank: r.rank,
        },
      ],
    };
  }

  const prevStatus = next.status;
  const events = [];
  let delta = 0;
  let disabledSet = false;
  if (r.degree === DEGREE.CRIT_FAIL) {
    if (next.status === STATUS.ARMED || next.status === STATUS.RESET)
      next.status = STATUS.TRIGGERED;
    events.push({ type: 'hazardTriggered', instanceKey: r.instanceKey });
  } else {
    const add = r.degree === DEGREE.CRIT_SUCCESS ? 2 : r.degree === DEGREE.SUCCESS ? 1 : 0;
    const component = findComponent(plan, inst.componentId);
    const before = inst.progress[r.disableId] ?? 0;
    const after = Math.min(optionCap(component, inst.progress, r.disableId), before + add);
    inst.progress[r.disableId] = after;
    delta = after - before;
    events.push({
      type: 'progress',
      instanceKey: r.instanceKey,
      disableId: r.disableId,
      value: after,
    });
    if (meetsDisable(component, inst.progress)) {
      inst.disabled = true;
      disabledSet = true;
      events.push({ type: 'instanceDisabled', instanceKey: r.instanceKey });
    }
  }
  normalize(next, plan);
  if (next.status === STATUS.DISABLED && prevStatus !== STATUS.DISABLED)
    events.push({ type: 'hazardDisabled' });
  next.history.push({
    kind: 'result',
    instanceKey: r.instanceKey,
    disableId: r.disableId,
    delta,
    disabledSet,
    statusChange: next.status !== prevStatus ? { from: prevStatus, to: next.status } : null,
    actorUuid: r.actorUuid,
    messageId: r.messageId,
    userId: r.userId,
    at: r.at,
  });
  return { state: next, events };
}

export function override(state, plan, { instanceKey: key, disableId, progress, disabled }) {
  const inst0 = state.instances.find((i) => keyOf(i) === key);
  if (!inst0)
    return { state, events: [{ type: 'ignored', reason: 'unknown-instance', instanceKey: key }] };
  const disable =
    disableId !== undefined ? findDisable(plan, inst0.componentId, disableId) : undefined;
  if (disableId !== undefined && !disable) {
    return { state, events: [{ type: 'ignored', reason: 'unknown-disable', instanceKey: key }] };
  }
  const next = clone(state);
  const inst = next.instances.find((i) => keyOf(i) === key);
  const prevStatus = next.status;
  const entry = {
    kind: 'override',
    instanceKey: key,
    disableId: disableId ?? null,
    progressDelta: 0,
    disabledChange: null,
    statusChange: null,
  };
  let target = disabled;
  if (disable && progress !== undefined) {
    const component = findComponent(plan, inst.componentId);
    const before = inst.progress[disableId] ?? 0;
    const after = Math.min(optionCap(component, inst.progress, disableId), Math.max(0, progress));
    inst.progress[disableId] = after;
    entry.progressDelta = after - before;
    if (target === undefined && meetsDisable(component, inst.progress)) target = true;
  }
  if (target !== undefined && target !== inst.disabled) {
    entry.disabledChange = { from: inst.disabled, to: target };
    inst.disabled = target;
  }
  normalize(next, plan);
  if (next.status !== prevStatus) entry.statusChange = { from: prevStatus, to: next.status };
  const events = [];
  if (next.status === STATUS.DISABLED && prevStatus !== STATUS.DISABLED)
    events.push({ type: 'hazardDisabled' });
  next.history.push(entry);
  return { state: next, events };
}

export function undo(state, plan) {
  if (!state.history.length) return state;
  const next = clone(state);
  revertEntry(next, plan, next.history.pop());
  return normalize(next, plan);
}

export function reset(state, plan) {
  const next = createInitialState(plan);
  next.history = [
    ...clone(state.history),
    { kind: 'reset', snapshot: { instances: clone(state.instances), status: state.status } },
  ];
  return next;
}

export function disabledCount(state) {
  return state.instances.filter((i) => i.disabled).length;
}

export function actionsRemaining(state, plan) {
  if (plan.actionsPerTurn == null) return null;
  let lost = 0;
  for (const inst of state.instances) {
    if (inst.disabled) lost += findComponent(plan, inst.componentId)?.actionsEach ?? 0;
  }
  return Math.max(0, plan.actionsPerTurn - lost);
}
