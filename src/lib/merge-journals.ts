import type { Habit, Store } from "./scheduler";

function sameDays(a: number[], b: number[] | undefined) {
  return b !== undefined && a.length === b.length && a.every(day => b.includes(day));
}

function sameSettings(a: Habit, b: Habit) {
  return a.name === b.name && a.color === b.color && a.start === b.start &&
    a.end === b.end && sameDays(a.weekdays, b.weekdays);
}

function unchanged(a: Habit, b: Habit) {
  return sameSettings(a, b) && Object.keys(a.fills).length === Object.keys(b.fills).length &&
    Object.keys(a.fills).every(day => a.fills[day] === b.fills[day]);
}

function mergeHabit(base: Habit | undefined, local: Habit | undefined, remote: Habit | undefined) {
  if (!local || !remote) {
    const present = local ?? remote;
    if (!base) return { habit: present, conflict: false };
    if (!present || unchanged(present, base)) return { habit: undefined, conflict: false };
    // A deletion and a concurrent edit require a choice about the entire habit.
    return { habit: local, conflict: true };
  }

  // Independent legacy calendars can assign the same monthly ID to unrelated habits.
  if (!base && !sameSettings(local, remote)) return { habit: local, conflict: true };
  if (unchanged(local, remote)) return { habit: remote, conflict: false };

  let conflict = false;
  function pick<T>(before: T | undefined, here: T, there: T, equal: (a: T, b: T | undefined) => boolean = Object.is): T {
    if (equal(here, there) || equal(here, before)) return there;
    if (!equal(there, before)) conflict = true;
    return here;
  }

  const name = pick(base?.name, local.name, remote.name);
  const color = pick(base?.color, local.color, remote.color);
  const start = pick(base?.start, local.start, remote.start);
  const end = pick(base?.end, local.end, remote.end);
  const weekdays = pick(base?.weekdays, local.weekdays, remote.weekdays, sameDays);
  const fills: Habit["fills"] = {};
  for (const day of new Set([...Object.keys(remote.fills), ...Object.keys(local.fills)])) {
    const fill = pick(base?.fills[day], local.fills[day], remote.fills[day]);
    if (!fill) continue;
    if (day < start || (end && day > end)) return { habit: local, conflict: true };
    fills[day] = fill;
  }
  if (end && end < start) return { habit: local, conflict: true };
  const habit: Habit = { id: local.id, name, color, start, weekdays, fills };
  if (end) habit.end = end;
  return { habit, conflict };
}

/**
 * Call with validated snapshots. A positive count means the result is only a
 * local-priority preview. Swap local and remote to preview the other choice.
 */
export function mergeJournals(base: Store | null, local: Store, remote: Store): { store: Store; conflicts: number } {
  const originals = new Map(base?.habits.map(h => [h.id, h]));
  const localById = new Map(local.habits.map(h => [h.id, h]));
  const remoteById = new Map(remote.habits.map(h => [h.id, h]));
  const habits: Habit[] = [];
  let conflicts = 0;

  // The UI prepends new habits. Use PC order for shared IDs to avoid reorder loops.
  const localOnly = local.habits.filter(h => !remoteById.has(h.id));
  for (const { id } of [...localOnly, ...remote.habits]) {
    const { habit, conflict } = mergeHabit(originals.get(id), localById.get(id), remoteById.get(id));
    if (habit) habits.push(habit);
    if (conflict) conflicts++;
  }
  return { store: { version: 2, habits }, conflicts };
}
