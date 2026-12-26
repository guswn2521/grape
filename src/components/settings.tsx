import { useRef, useState } from "react";
import { parseStore, SAFETY_KEY, type Store } from "@/lib/scheduler";
import { mergeJournals } from "@/lib/merge-journals";
import { LanSettings } from "./lan-settings";
import type { Lan } from "./use-lan";
import { Icon } from "./icons";
import { InstallPanel } from "./install";

type SettingsProps = {
  store: Store;
  lan: Lan;
  damaged?: string;
  today: string;
  restore: (store: Store) => boolean;
  undo?: () => void;
};

function readSafetyCopy() {
  try {
    return localStorage.getItem(SAFETY_KEY);
  } catch {
    return null;
  }
}

export function Settings({ store, lan, damaged, today, restore, undo }: SettingsProps) {
  const input = useRef<HTMLInputElement>(null);
  const [previous] = useState(readSafetyCopy);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<{ name: string; data: Store; current: Store }>();

  function download() {
    setError("");
    try {
      const file = new Blob([damaged ?? JSON.stringify(store)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = `오늘도-한-알-${damaged === undefined ? "백업" : "원본"}-${today}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch {
      setError("파일을 만들지 못했어요. 브라우저의 다운로드 설정을 확인해 주세요.");
    }
  }

  async function inspect(source: File | string) {
    setReading(true);
    setError("");
    try {
      const name = typeof source === "string" ? "삭제·복원 전 자동 백업" : source.name;
      const data = parseStore(typeof source === "string" ? source : await source.text());
      setPreview({ name, data, current: store });
    } catch {
      setError("백업을 읽을 수 없어요. 오늘도 한 알의 JSON 파일인지 확인해 주세요. 현재 기록은 그대로예요.");
    } finally {
      setReading(false);
    }
  }

  function confirmRestore(combine = false) {
    if (!preview) return;
    if (preview.current !== store) {
      setPreview(undefined);
      setError("확인하는 동안 기록이 바뀌었어요. 백업을 다시 선택해 주세요.");
      return;
    }
    const merged = combine ? mergeJournals(null, store, preview.data) : null;
    if (merged?.conflicts) {
      setError("같은 번호의 습관 내용이 달라 합치지 않았어요. 양쪽 백업을 보관하고 기록을 확인해 주세요.");
    } else if (!restore(merged?.store ?? preview.data)) {
      setError("복원할 수 없어요. 저장 공간과 다른 창의 변경 사항을 확인해 주세요. 기존 기록은 유지했어요.");
    }
  }

  return (
    <div className="settings">
      {damaged === undefined && <LanSettings lan={lan} store={store}/>}
      <section>
        <h3>기록 백업과 복원</h3>
        <p>{damaged !== undefined
          ? "손상된 기록을 읽을 수 없어요. 복원 전에 원본 파일을 따로 저장해 주세요."
          : lan.token ? "PC와 연결된 기록입니다. 교체와 삭제도 다른 기기에 반영돼요. 기존 웹사이트에서 받은 파일은 합치기로 가져오세요."
          : "기록은 이 브라우저에만 저장돼요. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 백업해 주세요."}</p>
        <div className="actions">
          <button type="button" className="secondary" onClick={download}>
            <Icon name="download" size={18}/>{damaged === undefined ? "백업 저장" : "원본 저장"}
          </button>
          <button type="button" className="secondary" disabled={reading || !!preview}
            onClick={() => input.current?.click()}>
            <Icon name="upload" size={18}/>파일 불러오기
          </button>
          <input ref={input} type="file" accept=".json,application/json" hidden
            aria-label="백업 파일 선택" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void inspect(file);
            }}/>
        </div>
        {!preview && previous !== null && (
          <button type="button" className="text-action" disabled={reading}
            onClick={() => inspect(previous)}>삭제·복원 전 기록 불러오기</button>
        )}
        {!preview && damaged === undefined && undo && (
          <button type="button" className="text-action" disabled={reading} onClick={undo}>
            마지막 변경 되돌리기
          </button>
        )}
        {reading && <p role="status">기록을 확인하고 있어요.</p>}
        {preview && (
          <div className="confirm">
            <div role="status" style={{ overflowWrap: "anywhere" }}>
              <strong>{preview.name}</strong>
              <p>습관 {preview.data.habits.length}개 · 포도알 {preview.data.habits.reduce(
                (total, habit) => total + Object.keys(habit.fills).length, 0)}알</p>
              <p>{preview.data.habits.slice(0, 3).map((habit) => habit.name).join(", ")}
                {preview.data.habits.length > 3 && ` 외 ${preview.data.habits.length - 3}개`}</p>
              <p>{preview.data.habits.length === 0
                ? "빈 백업이에요. 복원하면 현재 기록이 모두 지워져요."
                : "복원하면 이 기기의 현재 기록 전체가 위 백업으로 교체돼요."}</p>
            </div>
            <div className="actions">
              <button type="button" className="secondary"
                onClick={() => { setPreview(undefined); setError(""); }}>취소</button>
              {damaged === undefined && !!preview.data.habits.length &&
                <button type="button" className="secondary" onClick={() => confirmRestore(true)}>기록 합치기</button>}
              <button type="button" className="primary" onClick={() => confirmRestore()}>교체하고 복원</button>
            </div>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      <InstallPanel/>
    </div>
  );
}
