import assert from "node:assert/strict";
import test from "node:test";
import {
  LEGACY_KEY, STORAGE_KEY, SAFETY_KEY, writeStore, WEEKDAY_LABELS, dateKey, daysInMonth, isDue,
  monthStats, parseStore, shiftDay, shiftMonth, toggleDay, weekday,
} from "../src/lib/scheduler.ts";

const legacy = {
  activeColor: "#B0BFAD",
  months: {
    "2026-04": {
      title: "유산균 먹기",
      fills: { "2026-04-01": "#F6A9C4", "2026-04-30": "#ffdd00" },
    },
    "2026-05": { title: "", fills: {} },
    "2027-03": { title: "책 읽기", fills: { "2027-03-31": "#33AACC" } },
  },
};

const habit = {
  id: "habit-1",
  name: "걷기",
  color: "#ab12cd",
  start: "2026-04-13",
  end: "2026-04-24",
  weekdays: [1, 3, 5],
  fills: {},
};

const read = (data) => parseStore(JSON.stringify(data));
const saved = (...habits) => ({ version: 2, habits });

test("기존 첫 달과 마지막 달의 제목과 날짜별 색을 보존한다", () => {
  assert.equal(LEGACY_KEY, "ek-grape-scheduler-v1");
  assert.notEqual(STORAGE_KEY, LEGACY_KEY);
  const migrated = read(legacy);
  assert.equal(migrated.habits.length, 2);
  const [april, march] = migrated.habits;
  assert.equal(april.name, "유산균 먹기");
  assert.equal(april.color, "#b0bfad");
  assert.equal(april.start, "2026-04-01");
  assert.equal(april.end, "2026-04-30");
  assert.deepEqual(april.fills, {
    "2026-04-01": "#f6a9c4",
    "2026-04-30": "#ffdd00",
  });
  assert.equal(march.name, "책 읽기");
  assert.deepEqual(march.fills, { "2027-03-31": "#33aacc" });
  assert.deepEqual(read(migrated), migrated);
  assert.deepEqual(read(legacy), migrated);
});

test("연말과 연초에 월별 날짜와 요일이 이어진다", () => {
  assert.equal(daysInMonth("2026-12").at(-1), "2026-12-31");
  assert.equal(daysInMonth("2027-01")[0], "2027-01-01");
  assert.equal(WEEKDAY_LABELS[weekday("2027-01-01")], "금");
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
  assert.equal(shiftMonth("2026-12", 25), "2029-01");
});

test("이전 앱 사용 기간 밖의 기록과 제목만 입력한 달도 유지한다", () => {
  const result = read({
    version: 1, activeColor: "#ABCDEF", months: {
      "2024-02": { title: "", fills: { "2024-02-29": "#123abc" } },
      "2032-06": { title: "공부", fills: {} },
    },
  });
  const [february, june] = result.habits;
  assert.equal(february.name, "2024년 2월 기록");
  assert.equal(february.end, "2024-02-29");
  assert.equal(february.fills["2024-02-29"], "#123abc");
  assert.equal(june.name, "공부");
  assert.deepEqual(june.fills, {});
});

test("기기 현지 자정과 윤년, 서머타임에 날짜가 어긋나지 않는다", () => {
  assert.equal(dateKey(new Date(2027, 0, 1, 0, 0, 0)), "2027-01-01");
  assert.equal(dateKey(new Date(2027, 0, 1, 0, 0, -1)), "2026-12-31");
  assert.equal(daysInMonth("2100-02").length, 28);
  assert.equal(shiftDay("2028-03-01", -1), "2028-02-29");
  assert.equal(shiftDay("2026-03-08", 1), "2026-03-09");
  assert.equal(shiftDay("2026-11-01", 1), "2026-11-02");
});

test("월 중 시작일과 종료일은 포함하되 예정일, 오늘까지의 목표, 달성 횟수를 분리한다", () => {
  const tracked = { ...habit, fills: { "2026-04-13": "#eecdab", "2026-04-20": "#abcdef" } };
  assert.equal(isDue(habit, "2026-04-10"), false);
  assert.equal(isDue(habit, "2026-04-13"), true);
  assert.equal(isDue(habit, "2026-04-14"), false);
  assert.equal(isDue(habit, "2026-04-24"), true);
  assert.equal(isDue(habit, "2026-04-27"), false);
  assert.deepEqual(monthStats(tracked, "2026-04", "2026-04-12"), { goal: 6, due: 0, done: 0 });
  assert.deepEqual(monthStats(tracked, "2026-04", "2026-04-15"), { goal: 6, due: 2, done: 1 });
  assert.deepEqual(monthStats(tracked, "2026-04", "2026-05-01"), { goal: 6, due: 6, done: 2 });
});

test("요일을 바꾼 뒤에도 예전 기록을 집계하고 취소할 수 있다", () => {
  const edited = { ...habit, fills: { "2026-04-14": "#eecdab" } };
  assert.deepEqual(monthStats(edited, "2026-04", "2026-04-15"), { goal: 7, due: 3, done: 1 });
  assert.deepEqual(toggleDay(edited, "2026-04-14", "2026-04-15"), habit);
});

test("과거와 오늘 기록을 반복해도 중복되지 않으며 휴일, 잘못된 날짜, 미래는 차단한다", () => {
  const today = "2026-04-15";
  for (const key of ["2026-04-10", "2026-04-14", "2026-04-17", "2026-02-30", "invalid"]) {
    assert.equal(toggleDay(habit, key, today), habit);
  }
  const tracked = toggleDay(habit, "2026-04-13", today);
  let next = tracked;
  for (let i = 0; i < 101; i++) next = toggleDay(next, today, today);
  assert.deepEqual(next.fills, { "2026-04-13": habit.color, "2026-04-15": habit.color });
  assert.deepEqual(toggleDay(next, today, today), tracked);
  assert.deepEqual(habit.fills, {});
});

test("여러 습관과 종료일이 없는 습관의 백업을 그대로 복원한다", () => {
  const ongoing = { ...habit, id: "habit-2", fills: { "2038-01-01": "#abcdef" } };
  delete ongoing.end;
  const store = saved(habit, ongoing);
  assert.deepEqual(read(store), store);
  assert.deepEqual(read(saved()), saved());
});

test("손상된 파일, 지원하지 않는 버전, 중복 ID, 잘못된 이전 자료는 통째로 거부한다", () => {
  assert.throws(() => parseStore("{"));
  for (const data of [
    null, [], {}, { version: 3, habits: [] }, saved(habit, habit), { ...legacy, months: [] },
    { ...legacy, habits: [habit] }, { ...saved(habit), months: legacy.months },
    { ...legacy, months: { "2025-02": { title: "", fills: { "2025-02-29": "#aabbcc" } } } },
    { ...legacy, months: { "2025-13": { title: "", fills: {} } } },
    { ...legacy, months: { "2025-01": { title: "", fills: { "2025-02-01": "#aabbcc" } } } },
  ]) assert.throws(() => read(data));
});

test("불완전한 습관이 하나라도 있으면 유효한 일부만 복원하지 않는다", () => {
  for (const patch of [
    { id: "" }, { id: "?" }, { name: " " }, { name: "가".repeat(41) }, { color: "black" },
    { omittedRecords: {} },
    { start: "2026-02-29" }, { start: "0000-03-01" }, { end: "2026-04-01" }, { end: null },
    { weekdays: [1, 1] }, { weekdays: [-1] }, { weekdays: [7] }, { weekdays: [1.5] },
    { weekdays: [] }, { weekdays: ["5"] }, { fills: [] }, { fills: { "2026-04-15": "red" } },
    { fills: { "2026-04-01": "#000000" } }, { fills: { "2026-04-25": "#999999" } },
  ]) assert.throws(() => read(saved(habit, { ...habit, id: "habit-2", ...patch })));
});

function memoryStorage(current, backup, fail = false) {
  const values = new Map([[STORAGE_KEY, current], [SAFETY_KEY, backup]]);
  return {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (key === STORAGE_KEY && fail) throw new Error("저장 공간 부족");
      values.set(key, value);
    },
    removeItem: key => values.delete(key),
  };
}

test("저장 직전 다른 창에서 바뀐 자료를 오래된 기록으로 교체하지 않는다", () => {
  const original = JSON.stringify(saved(habit));
  const storage = memoryStorage(original, null);
  assert.equal(writeStore(storage, null, saved(), true), null);
  assert.equal(storage.getItem(STORAGE_KEY), original);
  assert.equal(storage.getItem(SAFETY_KEY), null);
});

test("삭제·복원 전 자료를 남기고, 교체 저장이 실패하면 직전 자동 백업도 보존한다", () => {
  const original = JSON.stringify(saved(habit));
  const prior = JSON.stringify(saved({ ...habit, id: "previous" }));
  const storage = memoryStorage(original, prior);
  assert.equal(writeStore(storage, original, saved(), true), JSON.stringify(saved()));
  assert.equal(storage.getItem(SAFETY_KEY), original);
  for (const current of [original, "broken"]) {
    const full = memoryStorage(current, prior, true);
    assert.throws(() => writeStore(full, current, read(JSON.parse(prior)), true));
    assert.equal(full.getItem(STORAGE_KEY), current);
    assert.equal(full.getItem(SAFETY_KEY), prior);
  }
});

test("손상된 원본을 복구할 때 정상 자동 백업을 손상본으로 덮어쓰지 않는다", () => {
  const good = JSON.stringify(saved(habit));
  const storage = memoryStorage("broken", good);
  assert.equal(writeStore(storage, "broken", saved(habit), true), good);
  assert.equal(storage.getItem(SAFETY_KEY), good);
});
