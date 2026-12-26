import { useEffect, useState } from "react";
import { dateKey, LEGACY_KEY, parseStore, STORAGE_KEY, writeStore, type Store } from "@/lib/scheduler";

import { useLan } from "./use-lan";

const empty: Store = { version: 2, habits: [] };
const failed = "이 기기에 저장하지 못했어요. 새로고침 전에 설정에서 백업을 받아 주세요.";

export type Journal = {
  store: Store;
  baseline: string | null;
  error?: string;
  damaged?: string;
  dirty?: boolean;
  migrate?: boolean;
  previous?: Store;
};

function loadJournal(): Journal {
  let baseline, original;
  try {
    baseline = localStorage.getItem(STORAGE_KEY);
    original = baseline ?? localStorage.getItem(LEGACY_KEY);
  } catch {
    return { store: empty, baseline: null, error: failed };
  }
  try {
    const store = original === null ? empty : parseStore(original);
    return { store, baseline, migrate: baseline === null && original !== null };
  } catch {
    return {
      store: empty, baseline, damaged: original ?? "",
      error: "저장된 기록을 읽지 못했어요. 원본을 보존했어요. 설정에서 백업을 복원해 주세요.",
    };
  }
}

// Compare the version we read before writing, so a stale tab cannot replace newer records.
function persist(journal: Journal, protect = false): Journal {
  try {
    const encoded = writeStore(localStorage, journal.baseline, journal.store, protect);
    if (encoded === null) {
      return { ...journal, dirty: true, error: "다른 창에서 기록이 바뀌어 저장을 멈췄어요. 이 창의 기록을 백업한 뒤 다시 열어 주세요." };
    }
    return { store: journal.store, baseline: encoded, previous: journal.previous };
  } catch {
    return { ...journal, dirty: true, error: failed };
  }
}

export function useJournal() {
  const [journal, setJournal] = useState(loadJournal);
  const lan = useLan(journal, setJournal);
  const [toast, setToast] = useState("");
  const [today, setToday] = useState(() => dateKey(new Date()));

  useEffect(() => {
    // Migration is additive, only after parsing the complete old store successfully.
    if (journal.migrate && !journal.error) {
      const migrated = persist(journal);
      queueMicrotask(() => setJournal(migrated));
    }
  }, [journal]);

  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(dateKey(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 50);
      timer = window.setTimeout(refresh, Math.min(midnight.getTime() - now.getTime(), 60_000));
    }
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    function changed(event: StorageEvent) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      if (journal.dirty || event.newValue === journal.baseline) return;
      setJournal(loadJournal());
      setToast("다른 창의 기록을 불러왔어요.");
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [journal]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [toast, journal]);

  function commit(store: Store, message: string, protect = false) {
    const next = persist({
      store, baseline: journal.baseline,
      previous: journal.damaged === undefined ? journal.store : undefined,
    }, protect);
    if (next.error && protect) {
      setJournal({ ...journal, error: "저장 공간이나 다른 창의 변경을 확인해 주세요. 기존 기록은 유지했어요." });
      return false;
    }
    setJournal(next);
    setToast(next.error ? "임시 기록이에요. 설정에서 백업해 주세요." : message);
    return true;
  }

  function undo() {
    if (!journal.previous) return;
    const next = persist({ store: journal.previous, baseline: journal.baseline });
    setJournal(next);
    setToast(next.error ? "저장하지 못했어요. 설정에서 백업해 주세요." : "이전 기록으로 되돌렸어요.");
  }

  return { journal, lan, today, toast, setToast, commit, undo };
}
