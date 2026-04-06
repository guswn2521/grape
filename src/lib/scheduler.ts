export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export const PASTEL_COLOR_PRESETS = [
  "#f6a9c4",
  "#ffc8da",
  "#ffd9c8",
  "#f7e6aa",
  "#cfe9df",
  "#d9d7fb",
] as const;

export const DEFAULT_ACTIVE_COLOR = PASTEL_COLOR_PRESETS[0];
export const SCHEDULER_STORAGE_KEY = "ek-grape-scheduler-v1";
export const YEAR_RANGE_LABEL = "2026.04 - 2027.03";
export const SCHEDULER_MONTH_COUNT = 12;

const START_YEAR = 2026;
const START_MONTH_INDEX = 3;
const GRAPE_SWAY_PX = 18;

export type MonthKey = `${number}-${string}`;
export type DateKey = `${number}-${string}-${string}`;

export type SchedulerMonthState = {
  title: string;
  fills: Record<DateKey, string>;
};

export type SchedulerStore = {
  activeColor: string;
  months: Record<MonthKey, SchedulerMonthState>;
};

export type SchedulerCell =
  | {
      kind: "empty";
      key: string;
    }
  | {
      kind: "day";
      key: DateKey;
      dateKey: DateKey;
      dayNumber: number;
      weekdayIndex: number;
      weekdayLabel: (typeof WEEKDAY_LABELS)[number];
    };

export type SchedulerWeek = {
  rowIndex: number;
  paddingStart: number;
  paddingEnd: number;
  cells: SchedulerCell[];
};

export type SchedulerMonth = {
  key: MonthKey;
  year: number;
  monthIndex: number;
  monthNumber: number;
  shortLabel: string;
  longLabel: string;
  daysInMonth: number;
  weeks: SchedulerWeek[];
  dateKeys: DateKey[];
};

function createLocalDate(year: number, monthIndex: number, day: number) {
  return new Date(year, monthIndex, day, 12);
}

function formatMonthKey(year: number, monthIndex: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}` as MonthKey;
}

function formatDateKey(year: number, monthIndex: number, day: number) {
  return `${formatMonthKey(year, monthIndex)}-${String(day).padStart(2, "0")}` as DateKey;
}

function buildMonth(year: number, monthIndex: number): SchedulerMonth {
  const monthKey = formatMonthKey(year, monthIndex);
  const firstDate = createLocalDate(year, monthIndex, 1);
  const daysInMonth = createLocalDate(year, monthIndex + 1, 0).getDate();
  const leadingEmpty = firstDate.getDay();
  const trailingEmpty = (7 - ((leadingEmpty + daysInMonth) % 7 || 7)) % 7;
  const flatCells: SchedulerCell[] = [];
  const dateKeys: DateKey[] = [];

  for (let index = 0; index < leadingEmpty; index += 1) {
    flatCells.push({
      kind: "empty",
      key: `${monthKey}-empty-start-${index}`,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = createLocalDate(year, monthIndex, day);
    const dateKey = formatDateKey(year, monthIndex, day);
    dateKeys.push(dateKey);
    flatCells.push({
      kind: "day",
      key: dateKey,
      dateKey,
      dayNumber: day,
      weekdayIndex: date.getDay(),
      weekdayLabel: WEEKDAY_LABELS[date.getDay()],
    });
  }

  for (let index = 0; index < trailingEmpty; index += 1) {
    flatCells.push({
      kind: "empty",
      key: `${monthKey}-empty-end-${index}`,
    });
  }

  const weeks: SchedulerWeek[] = [];

  for (let start = 0; start < flatCells.length; start += 7) {
    const rowIndex = start / 7;
    const paddingStart = rowIndex % 2 === 0 ? 0 : GRAPE_SWAY_PX;
    weeks.push({
      rowIndex,
      paddingStart,
      paddingEnd: GRAPE_SWAY_PX - paddingStart,
      cells: flatCells.slice(start, start + 7),
    });
  }

  return {
    key: monthKey,
    year,
    monthIndex,
    monthNumber: monthIndex + 1,
    shortLabel: `${monthIndex + 1}월`,
    longLabel: `${year}년 ${monthIndex + 1}월`,
    daysInMonth,
    weeks,
    dateKeys,
  };
}

export const SCHEDULER_MONTHS = Array.from({ length: SCHEDULER_MONTH_COUNT }, (_, index) => {
  const date = createLocalDate(START_YEAR, START_MONTH_INDEX + index, 1);
  return buildMonth(date.getFullYear(), date.getMonth());
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

function normalizeHexColor(color: string) {
  return color.toLowerCase();
}

function createMonthStateMap() {
  return SCHEDULER_MONTHS.reduce<Record<MonthKey, SchedulerMonthState>>((months, month) => {
    months[month.key] = {
      title: "",
      fills: {},
    };
    return months;
  }, {} as Record<MonthKey, SchedulerMonthState>);
}

export function createDefaultStore(): SchedulerStore {
  return {
    activeColor: DEFAULT_ACTIVE_COLOR,
    months: createMonthStateMap(),
  };
}

export function sanitizeStoredSchedulerStore(raw: unknown): SchedulerStore {
  const fallback = createDefaultStore();

  if (!isRecord(raw)) {
    return fallback;
  }

  const rawMonths = isRecord(raw.months) ? raw.months : {};

  const months = SCHEDULER_MONTHS.reduce<Record<MonthKey, SchedulerMonthState>>((monthMap, month) => {
    const storedMonth = rawMonths[month.key];
    const rawMonth: Record<string, unknown> = isRecord(storedMonth) ? storedMonth : {};
    const fills: Record<string, unknown> = isRecord(rawMonth.fills) ? rawMonth.fills : {};
    const validDateKeys = new Set(month.dateKeys);
    const normalizedFills = Object.entries(fills).reduce<Record<DateKey, string>>(
      (nextFills, [dateKey, value]) => {
        if (validDateKeys.has(dateKey as DateKey) && isHexColor(value)) {
          nextFills[dateKey as DateKey] = normalizeHexColor(value);
        }
        return nextFills;
      },
      {} as Record<DateKey, string>,
    );

    monthMap[month.key] = {
      title: typeof rawMonth.title === "string" ? rawMonth.title.slice(0, 40) : "",
      fills: normalizedFills,
    };

    return monthMap;
  }, {} as Record<MonthKey, SchedulerMonthState>);

  return {
    activeColor: isHexColor(raw.activeColor)
      ? normalizeHexColor(raw.activeColor)
      : fallback.activeColor,
    months,
  };
}
