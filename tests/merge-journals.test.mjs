import assert from "node:assert/strict";
import test from "node:test";
import { mergeJournals } from "../src/lib/merge-journals.ts";
import { parseStore } from "../src/lib/scheduler.ts";

const pink = "#ffaacc";
const mint = "#00bb88";
const early = "2026-04-01", late = "2026-04-20";
const walking = {
  id: "walk", name: "걷기", color: pink, start: early, weekdays: [1, 3, 5], fills: {},
};
const reading = { ...walking, id: "read", name: "독서" };
const store = (...habits) => ({ version: 2, habits });
const checked = (fills, patch = {}) => ({ ...walking, ...patch, fills });

test("첫 연결은 같은 ID의 날짜를 합치고 양쪽에서 독립적으로 만든 습관도 남긴다", () => {
  const water = { ...reading, id: "water", name: "물 마시기" };
  const local = store(reading, checked({ [early]: pink }));
  const remote = store(water, checked({ [late]: mint }));
  const expected = store(reading, water, checked({ [early]: pink, [late]: mint }));
  assert.deepEqual(mergeJournals(null, local, remote), { store: expected, conflicts: 0 });
  assert.deepEqual(mergeJournals(null, store(), remote).store, remote);
  assert.deepEqual(mergeJournals(null, local, store()).store, local);
  assert.deepEqual(mergeJournals(expected, local, expected).store, local);
});

test("다른 날의 기록과 취소, 이름·색·요일 변경은 독립적으로 합치고 이전 색은 유지한다", () => {
  const base = store(checked({ [early]: pink, [late]: pink }));
  const local = store(checked({ [early]: pink }, { name: "아침 산책", color: mint }));
  const remote = store(checked({ ...base.habits[0].fills, "2026-04-02": pink }, { weekdays: [4] }));
  const inputs = structuredClone([base, local, remote]);
  const expected = store(checked({ [early]: pink, "2026-04-02": pink },
    { name: "아침 산책", color: mint, weekdays: [4] }));
  for (const [left, right] of [[local, remote], [remote, local]]) {
    assert.deepEqual(mergeJournals(base, left, right), { store: expected, conflicts: 0 });
  }
  assert.deepEqual([base, local, remote], inputs);
});

test("지워진 습관은 상대가 그대로 두거나 양쪽 모두 지운 경우 되살리지 않는다", () => {
  const base = store(checked({ [early]: pink, [late]: mint }));
  const reordered = store(checked({ [late]: mint, [early]: pink }, { weekdays: [5, 1, 3] }));
  for (const [a, b] of [[store(), reordered], [reordered, store()], [store(), store()]]) {
    assert.deepEqual(mergeJournals(base, a, b), { store: store(), conflicts: 0 });
  }
});

test("삭제와 동시 수정이 겹치면 승인을 기다리고 선택 방향에 따라 한 습관만 달라진다", () => {
  const base = store(walking);
  const modified = checked({ [late]: pink });
  assert.deepEqual(mergeJournals(base, store(reading), store(modified)), { store: store(reading), conflicts: 1 });
  assert.deepEqual(mergeJournals(base, store(modified), store(reading)), { store: store(modified, reading), conflicts: 1 });
});

test("최초 연결에서 설정이 다른 동일 ID의 기록은 섞이지 않는다", () => {
  const a = store(checked({ [early]: pink }));
  const b = store(checked({ [late]: pink }, { name: "수영" }));
  assert.deepEqual(mergeJournals(null, a, b), { store: a, conflicts: 1 });
  assert.deepEqual(mergeJournals(null, b, a), { store: b, conflicts: 1 });
});

test("같은 값의 동시 기록은 한 번만 반영하고 여러 충돌은 습관별로 센다", () => {
  const base = store(walking, reading);
  const a = checked({ [early]: pink }, { name: "아침 걷기" });
  const b = checked({ [early]: mint, [late]: pink }, { name: "저녁 걷기" });
  assert.deepEqual(mergeJournals(base, store(a), store(a)), { store: store(a), conflicts: 0 });
  const local = store(a, { ...reading, name: "독서 10분" });
  const remote = store(b, { ...reading, name: "독서 15분" });
  const result = mergeJournals(base, local, remote);
  assert.equal(result.conflicts, 2);
  assert.deepEqual(result.store.habits[0], { ...a, fills: { [early]: pink, [late]: pink } });
  assert.deepEqual(mergeJournals(base, remote, local).store, remote);
});

test("동일 날짜의 해제와 재색칠이 겹치면 자동 적용하지 않는다", () => {
  const base = store(checked({ [early]: pink }));
  const cleared = store(walking);
  const changed = store(checked({ [early]: mint }));
  assert.deepEqual(mergeJournals(base, cleared, changed), { store: cleared, conflicts: 1 });
  assert.deepEqual(mergeJournals(base, changed, cleared), { store: changed, conflicts: 1 });
});

test("활동 기간을 줄이는 동안 추가된 기록이나 역전된 날짜 범위는 충돌로 처리한다", () => {
  const base = store(walking);
  const shortened = store({ ...walking, end: "2026-04-10" });
  for (const other of [store(checked({ [late]: mint })), store({ ...walking, start: late })]) {
    for (const [local, remote] of [[shortened, other], [other, shortened]]) {
      const result = mergeJournals(base, local, remote);
      assert.deepEqual(result, { store: local, conflicts: 1 });
      assert.deepEqual(parseStore(JSON.stringify(result.store)), result.store);
    }
  }
});

test("종료일 해제와 순서가 다른 동일 기록을 다시 보내도 PC의 순서가 안정적이다", () => {
  const base = store({ ...walking, end: late }, reading);
  const remote = store(reading, walking);
  const merged = mergeJournals(base, base, remote);
  assert.deepEqual(merged, { store: remote, conflicts: 0 });
  assert.equal(JSON.stringify(mergeJournals(remote, store(walking, reading), remote).store), JSON.stringify(remote));
});
