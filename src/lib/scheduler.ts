export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;
export const LEGACY_KEY = "ek-grape-scheduler-v1";
export const STORAGE_KEY = "ek-grape-scheduler-v2";

export type Habit = {
  id: string;
  name: string;
  color: string;
  start: string;
  end?: string;
  weekdays: number[];
  fills: Record<string, string>;
};

export type Store = { version: 2; habits: Habit[] };

const pad = (value: number) => String(value).padStart(2, "0");

// Today follows the device. Arithmetic on date-only keys uses UTC to avoid daylight-saving shifts.
export function dateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function weekday(key: string): number {
  return new Date(key).getUTCDay();
}

export function shiftDay(key: string, offset: number): string {
  const date = new Date(key);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function shiftMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function daysInMonth(month: string): string[] {
  const last = new Date(`${month}-01`);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return Array.from({ length: last.getUTCDate() }, (_, i) => `${month}-${pad(i + 1)}`);
}

export function isDue(habit: Habit, key: string): boolean {
  return key >= habit.start && (!habit.end || key <= habit.end) &&
    habit.weekdays.includes(weekday(key));
}

export function monthStats(habit: Habit, month: string, today: string) {
  let goal = 0;
  let due = 0;
  let done = 0;
  for (const key of daysInMonth(month)) {
    // A schedule edit must not erase the credit for a previously completed day.
    if (!habit.fills[key] && !isDue(habit, key)) continue;
    goal++;
    if (key <= today) {
      due++;
      if (habit.fills[key]) done++;
    }
  }
  return { goal, due, done };
}

export function toggleDay(habit: Habit, key: string, today: string): Habit {
  if (!isDateKey(key) || key > today || (!habit.fills[key] && !isDue(habit, key))) {
    return habit;
  }
  const fills = { ...habit.fills };
  if (fills[key]) delete fills[key];
  else fills[key] = habit.color;
  return { ...habit, fills };
}

function isDateKey(key: unknown): key is string {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key.startsWith("0000")) {
    return false;
  }
  const date = new Date(key);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key;
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("기록 형식이 올바르지 않아요. 백업 파일을 확인해 주세요.");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readColor(color: unknown): string {
  check(typeof color === "string" && /^#[\da-f]{6}$/i.test(color));
  return color.toLowerCase();
}

function readHabit(raw: unknown): Habit {
  check(isRecord(raw));
  check(Object.keys(raw).every((key) =>
    ["id", "name", "color", "start", "end", "weekdays", "fills"].includes(key)));
  const { id, name, color, start, end, weekdays, fills } = raw;
  check(typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id));
  check(typeof name === "string" && name.trim() && name.length <= 40);
  check(isDateKey(start) && (end === undefined || (isDateKey(end) && end >= start)));
  check(Array.isArray(weekdays) && weekdays.length > 0 && weekdays.length <= 7);
  check(weekdays.every((day) => Number.isInteger(day) && day >= 0 && day <= 6));
  check(new Set(weekdays).size === weekdays.length);
  check(isRecord(fills));
  const records: Record<string, string> = {};
  for (const [day, fill] of Object.entries(fills)) {
    check(isDateKey(day) && day >= start && (!end || day <= end));
    records[day] = readColor(fill);
  }
  const habit: Habit = { id, name, color: readColor(color), start, weekdays, fills: records };
  if (end !== undefined) habit.end = end;
  return habit;
}

function migrateMonths(raw: Record<string, unknown>): Habit[] {
  check(Object.keys(raw).every((key) => ["version", "months", "activeColor"].includes(key)));
  const color = readColor(raw.activeColor);
  check(isRecord(raw.months));
  const habits: Habit[] = [];
  for (const [month, entry] of Object.entries(raw.months)) {
    const start = `${month}-01`;
    check(isDateKey(start) && isRecord(entry));
    check(Object.keys(entry).every((key) => key === "title" || key === "fills"));
    const { title, fills } = entry;
    check(typeof title === "string" && title.length <= 40 && isRecord(fills));
    if (!title.trim() && !Object.keys(fills).length) continue;
    habits.push(readHabit({
      id: `legacy-${month}`,
      name: title.trim() ? title : `${month.slice(0, 4)}년 ${Number(month.slice(5))}월 기록`,
      color,
      start,
      end: daysInMonth(month).at(-1),
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      fills,
    }));
  }
  return habits;
}

// Reject the entire import on any invalid record. Never silently drop part of a backup.
export function parseStore(raw: string): Store {
  const data: unknown = JSON.parse(raw);
  check(isRecord(data));
  if (data.version === undefined || data.version === 1) {
    return { version: 2, habits: migrateMonths(data) };
  }
  check(data.version === 2 && Array.isArray(data.habits));
  check(Object.keys(data).every((key) => key === "version" || key === "habits"));
  const habits = data.habits.map(readHabit);
  check(new Set(habits.map((habit) => habit.id)).size === habits.length);
  return { version: 2, habits };
}

export const SAFETY_KEY = STORAGE_KEY + "-before-replace";

// Null means a different tab has changed the store since this tab last read it.
export function writeStore(
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  baseline: string | null,
  store: Store,
  protect = false,
): string | null {
  const current = storage.getItem(STORAGE_KEY);
  const encoded = JSON.stringify(store);
  if (current === encoded) return encoded;
  if (current !== baseline) return null;

  let previous: string | null = null;
  let backup = protect && current !== null;
  if (backup && current !== null) {
    try {
      parseStore(current);
    } catch {
      // Keep a usable safety copy when the main file itself is damaged.
      backup = false;
    }
    if (backup) {
      previous = storage.getItem(SAFETY_KEY);
      storage.setItem(SAFETY_KEY, current);
    }
  }
  try {
    storage.setItem(STORAGE_KEY, encoded);
  } catch (error) {
    if (backup) {
      if (previous === null) storage.removeItem(SAFETY_KEY);
      else storage.setItem(SAFETY_KEY, previous);
    }
    throw error;
  }
  return encoded;
}
