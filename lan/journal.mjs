import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { dateKey, isDue, parseStore, toggleDay } from "../src/lib/scheduler.ts";

const random = () => randomBytes(32).toString("base64url");
const hash = text => createHash("sha256").update(text).digest("hex");
const validToken = token => typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
export const MAX_BYTES = 2 * 1024 * 1024;

export class JournalError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(condition, status, message) {
  if (!condition) throw new JournalError(status, message);
}

// All read/modify/write steps run synchronously in the single PC process.
function write(path, text) {
  const temp = path + "." + random() + ".tmp";
  try {
    writeFileSync(temp, text, { encoding: "utf8", mode: 0o600, flag: "wx", flush: true });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

export function openJournal(folder, now = Date.now) {
  const file = join(folder, "journal.json");
  const keys = join(folder, "devices.json");
  const backup = join(folder, "journal.previous.json");
  const initial = { version: 2, habits: [] };
  if (!existsSync(file)) {
    if (existsSync(backup) || existsSync(keys)) throw Error("기록 파일이 없습니다. 백업을 확인하세요.");
    write(file, JSON.stringify(initial));
  }
  const registry = existsSync(keys)
    ? JSON.parse(readFileSync(keys, "utf8"))
    : { id: random(), entries: [] };
  if (!validToken(registry.id) || !Array.isArray(registry.entries) || !registry.entries.every(entry =>
    entry && validToken(entry.id) && Number.isFinite(entry.created) &&
    typeof entry.digest === "string" && /^[0-9a-f]{64}$/.test(entry.digest) &&
    (entry.kind === "device" || (entry.kind === "widget" && typeof entry.habitId === "string" &&
      (entry.source === "owner" || validToken(entry.source)))))) {
    throw Error("기기 목록을 확인하세요.");
  }
  if (!existsSync(keys)) write(keys, JSON.stringify(registry));
  const owner = random();
  let invite;
  function updateEntries(entries) {
    write(keys, JSON.stringify({ id: registry.id, entries }));
    registry.entries = entries;
  }
  function addKey(kind, token, fields) {
    const entry = { id: random(), kind, digest: hash(token), created: now(), ...fields };
    updateEntries([...registry.entries, entry]);
  }
  function read() {
    const text = readFileSync(file, "utf8");
    const store = parseStore(text);
    return { store, revision: hash(text) };
  }
  read(); // Fail closed on unreadable files before accepting any pairing requests.
  function save(prior, store) {
    const text = JSON.stringify(store);
    check(Buffer.byteLength(text) <= MAX_BYTES, 413, "기록이 너무 커요. PC에서 확인해 주세요.");
    const revision = hash(text);
    if (revision !== prior.revision) {
      write(backup, JSON.stringify(prior.store));
      write(file, text);
      const ids = new Set(store.habits.map(h => h.id));
      const filtered = registry.entries.filter(e => e.kind !== "widget" || ids.has(e.habitId));
      if (filtered.length !== registry.entries.length) updateEntries(filtered);
    }
    return { revision, store };
  }
  function match(token, kind) {
    if (!validToken(token)) return;
    const digest = hash(token);
    return registry.entries.find(e => e.kind === kind && e.digest === digest);
  }
  function active() {
    if (invite && invite.expires <= now()) invite = undefined;
    return invite;
  }

  function api(action, body, token, loopback) {
    check(body && typeof body === "object" && !Array.isArray(body), 400, "잘못된 요청이에요.");
    const admin = loopback && token === owner;
    const device = !loopback && match(token, "device");
    const authError = "연결이 해제됐어요. PC에서 다시 연결해 주세요.";
    active();

    if (action === "shortcut" && !loopback) {
      const key = match(body.token, "widget");
      check(key, 403, "단축어 키를 다시 확인해 주세요.");
      const snapshot = read();
      const today = dateKey(new Date(now()));
      const habit = snapshot.store.habits.find(h => h.id === key.habitId);
      check(habit, 404, "등록한 습관이 없어요.");
      if (habit.fills[today]) return "오늘은 이미 기록했어요.";
      if (!isDue(habit, today)) return "오늘은 이 습관을 쉬는 날이에요.";
      const habits = snapshot.store.habits.map(h => h === habit ? toggleDay(h, today, today) : h);
      save(snapshot, { version: 2, habits });
      return "오늘 포도알을 채웠어요!";
    }
    if (action === "join" && !loopback) {
      check(validToken(token) && !device && !match(token, "widget"), 400, "기기 키를 확인해 주세요.");
      check(invite && !invite.pending, 410, "이미 사용했거나 만료됐어요. 새 QR을 받으세요.");
      if (body.code !== invite.code && body.code !== invite.pin) {
        if (++invite.attempts >= 5) invite = undefined;
        throw new JournalError(400, "연결 번호가 일치하지 않아요.");
      }
      invite.pending = { token, verify: String(randomInt(100000, 1000000)) };
      return { verify: invite.pending.verify, expires: invite.expires };
    }
    if (action === "wait" && !loopback) {
      if (device) return { approved: true, server: registry.id };
      check(invite?.pending && invite.pending.token === token, 410, "연결 요청이 끝났어요. 다시 시도해 주세요.");
      return { approved: false };
    }
    check(admin || device, 401, authError);
    if (action === "sync") {
      const snapshot = read();
      if (body.revision !== snapshot.revision) return { ...snapshot, server: registry.id, accepted: false };
      if (body.store === undefined) return { revision: snapshot.revision, server: registry.id };
      check(body.server === registry.id, 409, "저장할 PC가 변경됐어요.");
      let next;
      try {
        check(body.store?.version === 2, 400, "기록 버전을 확인해 주세요.");
        next = parseStore(JSON.stringify(body.store));
      } catch {
        throw new JournalError(400, "잘못된 기록이에요. 원본은 그대로 두었어요.");
      }
      return { ...save(snapshot, next), server: registry.id, accepted: true };
    }
    if (action === "widget") {
      const habit = read().store.habits.find(h => h.id === body.habitId);
      check(habit, 409, "먼저 습관을 PC와 동기화해 주세요.");
      const source = admin ? "owner" : device.id;
      const key = random();
      check(registry.entries.length < 128, 409, "사용하지 않는 연결을 정리해 주세요.");
      addKey("widget", key, { source, habitId: habit.id });
      return { token: key };
    }
    if (action === "disconnect" && device) {
      updateEntries(registry.entries.filter(e => e.id !== device.id && e.source !== device.id));
      return {};
    }
    check(admin, 403, "PC에서만 변경할 수 있어요.");
    switch (action) {
      case "admin":
        return {
          entries: registry.entries.map(({ id, kind, created, habitId }) => ({ id, kind, created, habitId })),
          expires: invite?.expires, verify: invite?.pending?.verify,
        };
      case "invite":
        invite = {
          code: random(), pin: String(randomInt(10000000, 100000000)),
          expires: now() + 300000, attempts: 0,
        };
        return { code: invite.code, pin: invite.pin, expires: invite.expires };
      case "approve":
        check(invite?.pending && body.verify === invite.pending.verify, 409, "연결 번호가 변경됐어요.");
        addKey("device", invite.pending.token, {});
        invite = undefined;
        return {};
      case "cancel":
        invite = undefined;
        return {};
      case "revoke":
        check(registry.entries.some(e => e.id === body.id), 404, "연결을 찾지 못했어요.");
        updateEntries(registry.entries.filter(e => e.id !== body.id && e.source !== body.id));
        return {};
      default:
        throw new JournalError(404, "지원하지 않는 요청이에요.");
    }
  }
  return { owner, api, inviting: () => !!active() };
}
