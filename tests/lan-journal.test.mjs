import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { JournalError, openJournal } from "../lan/journal.mjs";

const phone = "a".repeat(43);
const other = "b".repeat(43);
const monday = new Date(2026, 3, 13, 12).getTime();
const walk = {
  id: "walk", name: "걷기", color: "#ae58cb", weekdays: [1], start: "2026-04-01", fills: {},
};
const read = { ...walk, id: "read", name: "독서" };
const store = (...habits) => ({ version: 2, habits });

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "one-grape-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let now = monday;
  const restart = () => openJournal(dir, () => now);
  const journal = restart();
  const pc = (action, body = {}) => journal.api(action, body, journal.owner, true);
  const mobile = (action, body = {}, token = phone) => journal.api(action, body, token, false);
  function pair() {
    const { code } = pc("invite");
    const { verify } = mobile("join", { code });
    pc("approve", { verify });
  }
  return {
    dir, journal, pc, mobile, pair, restart,
    setTime(time) { now = time; },
    file(name) { return readFileSync(join(dir, name), "utf8"); },
    save(data) { return pc("sync", { ...pc("sync"), store: data }); },
  };
}

function refuses(status, action) {
  assert.throws(action, error => error instanceof JournalError && error.status === status);
}

test("QR은 한 번만 신청할 수 있고 PC에서 같은 확인 번호를 승인해야 연결된다", t => {
  const { pc, mobile, journal } = setup(t);
  const { code } = pc("invite");
  const request = mobile("join", { code });
  assert.match(request.verify, /^\d{6}$/);
  assert.equal(pc("admin").verify, request.verify);
  assert.deepEqual(mobile("wait"), { approved: false });
  refuses(401, () => mobile("sync"));
  refuses(410, () => mobile("join", { code }, other));
  refuses(410, () => mobile("wait", {}, other));
  refuses(409, () => pc("approve", { verify: "000000" }));
  pc("approve", { verify: request.verify });
  assert.equal(journal.inviting(), false);
  assert.deepEqual(mobile("wait"), { approved: true, server: pc("sync").server });
  assert.deepEqual(mobile("sync"), pc("sync"));
  refuses(409, () => pc("approve", { verify: request.verify }));
  refuses(410, () => mobile("join", { code }, other));
});

test("5분이 지나거나 취소한 QR은 대기 중인 요청까지 무효화한다", t => {
  const { pc, mobile, setTime, journal } = setup(t);
  const { pin, expires } = pc("invite");
  assert.equal(expires, monday + 300_000);
  const request = mobile("join", { code: pin });
  setTime(expires);
  assert.equal(journal.inviting(), false);
  refuses(409, () => pc("approve", request));
  refuses(410, () => mobile("wait"));
  refuses(410, () => mobile("join", { code: pin }));
  const { code } = pc("invite");
  const pending = mobile("join", { code });
  pc("cancel");
  refuses(409, () => pc("approve", pending));
  refuses(410, () => mobile("wait"));
  refuses(410, () => mobile("join", { code }));
  assert.deepEqual(pc("admin").entries, []);
});

test("연결 번호 다섯 번 오입력 후에는 새 초대가 필요하다", t => {
  const { pc, mobile, pair } = setup(t);
  const { code } = pc("invite");
  refuses(400, () => mobile("join", { code }, "short"));
  for (let i = 0; i < 5; i++) refuses(400, () => mobile("join", { code: "00000000" }));
  refuses(410, () => mobile("join", { code }));
  pair();
  assert.equal(pc("admin").entries.length, 1);
});

test("PC 관리 기능, 휴대폰 동기화, 습관별 단축어의 권한이 분리된다", t => {
  const { journal, pc, mobile, pair, save } = setup(t);
  save(store(walk));
  pair();
  refuses(401, () => mobile("sync", {}, journal.owner));
  refuses(401, () => journal.api("sync", {}, phone, true));
  refuses(401, () => mobile("sync", {}, other));
  for (const action of ["invite", "cancel", "approve", "admin", "revoke"]) {
    refuses(403, () => mobile(action));
  }
  refuses(409, () => mobile("widget", { habitId: "missing" }));
  const { token } = mobile("widget", { habitId: walk.id });
  refuses(401, () => mobile("sync", {}, token));
  refuses(403, () => mobile("shortcut", { token: phone }));
  const entries = pc("admin").entries;
  assert.ok(entries.every(entry => !("digest" in entry) && !("token" in entry)));
  pc("revoke", { id: entries.find(e => e.kind === "widget").id });
  refuses(403, () => mobile("shortcut", { token }));
  assert.deepEqual(mobile("sync").store, store(walk));
});

test("단축어를 반복해도 지정한 습관만 한 번 채우고 쉬는 날은 건너뛴다", t => {
  const { pc, mobile, save, setTime, file } = setup(t);
  const before = store(walk, read);
  save(before);
  const { token } = pc("widget", { habitId: walk.id });
  const check = () => mobile("shortcut", { token, habitId: read.id, date: "2025-01-01" }, null);
  check();
  const after = pc("sync");
  assert.deepEqual(after.store, store({ ...walk, fills: { "2026-04-13": walk.color } }, read));
  check();
  setTime(new Date(2026, 3, 14, 12).getTime());
  check();
  assert.deepEqual(pc("sync"), after);
  assert.deepEqual(JSON.parse(file("journal.previous.json")), before);
  save(store(read));
  save(before);
  refuses(403, check);
});

test("연결 해제 시 해당 휴대폰이 만든 단축어만 함께 해제된다", t => {
  const { pc, mobile, save, pair, restart } = setup(t);
  save(store(walk));
  const ownerWidget = pc("widget", { habitId: walk.id });
  for (const action of ["disconnect", "revoke"]) {
    pair();
    const widget = mobile("widget", { habitId: walk.id });
    if (action === "disconnect") mobile(action);
    else pc(action, { id: pc("admin").entries.find(e => e.kind === "device").id });
    refuses(401, () => mobile("sync"));
    refuses(403, () => mobile("shortcut", widget));
    assert.deepEqual(pc("admin").entries.map(e => e.kind), ["widget"]);
    const next = restart();
    refuses(401, () => next.api("sync", {}, phone, false));
    refuses(403, () => next.api("shortcut", widget, null, false));
  }
  mobile("shortcut", ownerWidget);
  assert.equal(pc("sync").store.habits[0].fills["2026-04-13"], walk.color);
});

test("오래된 저장은 최신 PC 기록을 돌려주고 다른 PC의 저장과 잘못된 기록은 거절한다", t => {
  const { pc, mobile, save, pair, file } = setup(t);
  pair();
  const stale = mobile("sync");
  const current = save(store(walk));
  const { server, revision } = current;
  assert.equal(current.accepted, true);
  assert.deepEqual(mobile("sync", { ...stale, store: store(read) }), { ...current, accepted: false });
  assert.deepEqual(mobile("sync", { revision }), { revision, server });
  refuses(409, () => mobile("sync", { ...current, server: "other", store: store() }));
  for (const invalid of [store(walk, walk), store({ ...walk, color: "invalid" }), { version: 1 }]) {
    refuses(400, () => mobile("sync", { ...current, store: invalid }));
  }
  assert.deepEqual(pc("sync").store, store(walk));
  assert.deepEqual(JSON.parse(file("journal.previous.json")), store());
});

test("재시작해도 승인한 기기와 기록은 유지하고 미승인 초대와 이전 PC 키는 폐기한다", t => {
  const { pc, mobile, journal, pair, save, restart, file } = setup(t);
  pair();
  save(store(walk));
  const widget = mobile("widget", { habitId: walk.id });
  const { code } = pc("invite");
  mobile("join", { code }, other);
  const snapshot = pc("sync");
  for (const key of [phone, widget.token, journal.owner, code]) assert.ok(!file("devices.json").includes(key));
  const next = restart();
  assert.deepEqual(next.api("sync", {}, phone, false), snapshot);
  refuses(401, () => next.api("admin", {}, journal.owner, true));
  refuses(410, () => next.api("wait", {}, other, false));
  next.api("shortcut", widget, null, false);
  assert.equal(JSON.parse(file("journal.json")).habits[0].fills["2026-04-13"], walk.color);
});

test("기록이 손상되거나 사라지면 자동으로 빈 파일을 덮어쓰지 않는다", t => {
  const { dir, save, restart, file } = setup(t);
  save(store(walk));
  save(store(walk, read));
  const path = join(dir, "journal.json");
  for (const broken of ["{", JSON.stringify(store({ ...walk, start: "invalid" }))]) {
    writeFileSync(path, broken);
    assert.throws(restart);
    assert.throws(() => save(store()));
    assert.equal(file("journal.json"), broken);
    assert.deepEqual(JSON.parse(file("journal.previous.json")), store(walk));
  }
  rmSync(path);
  assert.throws(restart);
  assert.equal(existsSync(path), false);
});

test("기기 목록이 손상된 경우에도 새 키로 재설정하거나 저장된 기록을 변경하지 않는다", t => {
  const { dir, save, restart, file } = setup(t);
  save(store(walk));
  const before = file("journal.json");
  for (const broken of ["{", JSON.stringify({ id: "broken", entries: [] }), JSON.stringify({ id: "a".repeat(43), entries: [null] })]) {
    writeFileSync(join(dir, "devices.json"), broken);
    assert.throws(restart);
    assert.equal(file("devices.json"), broken);
    assert.equal(file("journal.json"), before);
  }
});
