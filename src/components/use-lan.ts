import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { localRole, DEVICE, CURSOR, request, RequestError, validateSnapshot, type Snapshot } from "@/lib/lan-client";
import { mergeJournals } from "@/lib/merge-journals";
import { STORAGE_KEY, parseStore, writeStore, type Store } from "@/lib/scheduler";
import type { Journal } from "./use-journal";

type Conflict = { count: number; local: Store; remote: Snapshot; base: Store | null };
const waiting = "PC 연결 대기 중 · 이 기기에 저장";
const ok = "동기화 완료";
const failure = "동기화 보류 · 저장 공간과 백업 확인";
const encode = JSON.stringify;
const canonical = (store: Store) => encode(parseStore(encode(store)));
const otherPC = "다른 PC의 기록이에요. 설정에서 확인해 주세요.";

function initial() {
  const role = localRole();
  const fragment = new URLSearchParams(location.hash.slice(1));
  const code = role === "phone" ? fragment.get("pair") : null;
  const owner = role === "pc" ? fragment.get("owner") : null;
  let token = null;
  try {
    if (role !== "standalone") token = localStorage.getItem(DEVICE);
  } catch { /* Keep the offline journal usable. */ }
  return {
    role, code: code && /^[\w-]{43}$/.test(code) ? code : null,
    token: owner && /^[\w-]{43}$/.test(owner) ? owner : token,
  };
}

export function useLan(journal: Journal, setJournal: Dispatch<SetStateAction<Journal>>) {
  const [session, setSession] = useState(initial);
  const { role, code, token } = session;
  const [status, setStatus] = useState("연결 확인 중");
  const [conflict, setConflict] = useState<Conflict>();
  const verified = useRef<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (role === "standalone") return;
    if (location.hash.startsWith("#owner=") || location.hash.startsWith("#pair=")) {
      history.replaceState(null, "", location.pathname);
    }
    if (role === "pc" && token) {
      try { localStorage.setItem(DEVICE, token); } catch { /* Shown by the first sync. */ }
    }
    function changed(event: StorageEvent) {
      if (event.key !== DEVICE && event.key !== null) return;
      setSession(s => ({ ...s, token: event.newValue, code: null }));
      setConflict(undefined);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [role, token]);

  const connect = useCallback((next: string | null) => {
    if (next) {
      localStorage.setItem(DEVICE, next);
    } else {
      localStorage.removeItem(DEVICE);
    }
    setSession({ role, token: next, code: null });
    setStatus("연결 확인 중");
    setConflict(undefined);
  }, [role]);

  useEffect(() => {
    if (role === "standalone" || !token || journal.error || journal.damaged !== undefined || conflict) return;
    const auth = token;
    let stopped = false;
    let running = false;
    let timer: number;
    async function exchange() {
      if (stopped || localStorage.getItem(DEVICE) !== auth) return;
      let cursor = localStorage.getItem(CURSOR);
      const saved = cursor ? JSON.parse(cursor) : null;
      const base = saved ? validateSnapshot(saved) : null;
      const pending = saved?.pending ? parseStore(encode(saved.pending)) : null;
      const stored = localStorage.getItem(STORAGE_KEY);
      if (journal.baseline !== stored) return;
      const local = stored === null ? (base?.store ?? journal.store) : parseStore(stored);
      const push = !!base && !pending && verified.current === auth && stored !== null &&
        encode(local) !== encode(base.store);
      let payload: object = {};
      if (push) {
        // Preserve the in-flight snapshot. The user might undo before the PC answers.
        cursor = encode({ ...base, pending: local });
        localStorage.setItem(CURSOR, cursor);
        payload = { ...base, store: local };
      } else if (stored !== null && verified.current === auth && !pending) {
        payload = { revision: base?.revision };
      }
      const response = await request<Snapshot & { accepted?: boolean }>("sync", auth, payload);
      if (localStorage.getItem(DEVICE) !== auth || localStorage.getItem(CURSOR) !== cursor) return;
      if (base && response.server !== base.server) {
        if (!stopped) setStatus(otherPC);
        return;
      }
      verified.current = auth;
      if (!response.store && base && response.revision === base.revision && !push) {
        if (!stopped) setStatus(ok);
        return;
      }
      const remote = validateSnapshot(response);
      // An acknowledgement advances the base even when a new edit ended this effect.
      if (response.accepted || (pending && encode(pending) === encode(remote.store))) {
        localStorage.setItem(CURSOR, encode(remote));
        if (!stopped) setStatus(encode(local) === encode(remote.store) ? ok : "PC에 합치는 중");
        return;
      }
      if (stopped || localStorage.getItem(STORAGE_KEY) !== stored) return;
      const result = mergeJournals(base?.store ?? null, local, remote.store);
      if (pending && remote.revision !== base?.revision && encode(pending) !== encode(local)) {
        // Lost acknowledgement followed by both a PC change and a newer local edit.
        // Preserve each side for explicit review instead of guessing the write order.
        setConflict({ count: Math.max(1, result.conflicts), local, remote, base: pending });
        return;
      }
      if (result.conflicts) {
        setConflict({ count: result.conflicts, local, remote, base: base?.store ?? null });
        return;
      }
      const merged = result.store;
      const changed = encode(merged) !== encode(local) || stored === null;
      if (changed) {
        const next = writeStore(localStorage, stored, merged, !base && !!stored);
        if (!next) return;
        setJournal({ store: merged, baseline: next });
      }
      localStorage.setItem(CURSOR, encode(remote));
      setStatus(encode(merged) === encode(remote.store) ? ok : "PC에 합치는 중");
    }

    async function sync() {
      if (running || stopped) return;
      running = true;
      window.clearTimeout(timer);
      try {
        if (navigator.locks) await navigator.locks.request("grape-sync", exchange);
        else await exchange();
      } catch (error) {
        if (!stopped) {
          if (error instanceof RequestError && error.status === 401) {
            if (localStorage.getItem(DEVICE) === auth) localStorage.removeItem(DEVICE);
            setSession(s => ({ ...s, token: null }));
          } else {
            setStatus(error instanceof RequestError ? (error.status ? error.message : waiting) : failure);
          }
        }
      } finally {
        running = false;
        if (!stopped) timer = window.setTimeout(sync, document.hidden ? 30000 : 3500);
      }
    }
    timer = window.setTimeout(sync, 100);
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [token, journal, role, conflict, retry, setJournal]);

  function resolveConflict(preferLocal: boolean) {
    if (!conflict) return;
    const { base, remote, local } = conflict;
    if (encode(local) === canonical(journal.store)) {
      const choice = preferLocal ? mergeJournals(base, local, remote.store) : mergeJournals(base, remote.store, local);
      const baseline = writeStore(localStorage, journal.baseline, choice.store, true);
      if (baseline === null) throw new Error("다른 창의 기록을 확인해 주세요.");
      setJournal({ store: choice.store, baseline });
      localStorage.setItem(CURSOR, encode(remote));
    }
    setConflict(undefined);
  }

  const label = journal.error ? "기록 확인 필요" : conflict ? "기록 충돌 확인" : token ? status :
    role === "pc" ? "시작 프로그램에서 열어 주세요" : "PC 연결";
  function acceptNewPC() {
    localStorage.removeItem(CURSOR);
    setStatus("새 PC의 기록 확인 중");
    setRetry(n => n + 1);
  }
  return { role, token, code, label, connect, conflict, resolveConflict,
    resetPC: status === otherPC ? acceptNewPC : null, retry: () => setRetry(n => n + 1) };
}

export type Lan = ReturnType<typeof useLan>;
