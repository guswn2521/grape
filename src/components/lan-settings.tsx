import { useEffect, useState } from "react";
import { downloads } from "@/lib/downloads";
import { request, RequestError, secret } from "@/lib/lan-client";
import type { Store } from "@/lib/scheduler";
import type { Lan } from "./use-lan";
import { PcPairing } from "./pc-pairing";
import styles from "./lan-settings.module.css";

function Join({ lan }: { lan: Lan }) {
  const [pin, setPin] = useState("");
  const [pending, setPending] = useState<{ token: string; verify: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { connect } = lan;

  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(async () => {
      try {
        const result = await request<{ approved: boolean }>("wait", pending.token);
        if (result.approved) {
          clearInterval(timer);
          connect(pending.token);
        }
      } catch (err) {
        if (err instanceof RequestError && !err.status) return;
        clearInterval(timer);
        setError(err instanceof RequestError ? err.message : "연결 정보를 저장할 수 없어요.");
        setPending(undefined);
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [pending, connect]);

  async function join() {
    setError("");
    setBusy(true);
    try {
      const token = secret();
      const pair = await request<{ verify: string }>("join", token, { code: pin || lan.code });
      setPending({ token, verify: pair.verify });
    } catch (err) {
      setError(err instanceof RequestError ? err.message : "연결을 시작하지 못했어요.");
    } finally { setBusy(false); }
  }

  return <section>
    <h3>내 PC와 연결</h3>
    {pending ? <div className="confirm" role="status">
      <p>이 창을 열어 두고 PC에 같은 번호가 보일 때만 승인하세요.</p>
      <strong className={styles.code}>{pending.verify}</strong>
    </div> : <>
      <p>같은 Wi-Fi에서 PC와 이 기기의 습관을 합쳐요. 처음 연결하기 전에 두 기기의 기록을 백업하세요.</p>
      {lan.code && <p>PC의 QR을 읽었어요. 아래 버튼을 눌러 연결을 요청하세요.</p>}
      <label>PC의 8자리 번호 {lan.code && "(새 번호를 쓸 때만)"}
        <input type="text" value={pin} inputMode="numeric" maxLength={8} autoComplete="off"
          onChange={e => setPin(e.target.value.replace(/\D/g, ""))} placeholder="설정에서 QR 만들기"/>
      </label>
      <button className="primary" disabled={busy || (pin.length !== 8 && !(lan.code && !pin))} onClick={join}>연결 요청</button>
      <p>홈 화면에 설치한 앱과 Safari는 저장 공간이 다를 수 있어요. Safari에서 이미 연결했다면 PC에서 새 번호를 발급해 홈 화면 앱을 연결하세요.</p>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

function CopyField({ label, value, hidden }: { label: string; value: string; hidden?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  return <div className={styles.copy}>
    <label>{label}
      <input readOnly type={hidden && !manual ? "password" : "text"} value={value} onFocus={e => e.target.select()}/>
    </label>
    <button className="secondary" aria-label={label + " 복사"} onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setCopied(true);
      } catch { setManual(true); }
    }}>{copied ? "복사됨" : "복사"}</button>
    {manual && <p>입력칸을 길게 눌러 복사하세요.</p>}
  </div>;
}

function Widget({ token, store }: { token: string; store: Store }) {
  const [id, setId] = useState("");
  const habit = store.habits.find(h => h.id === id) ?? store.habits[0];
  const [key, setKey] = useState<{ id: string; url: string; token: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <details className={styles.widget}>
    <summary>아이폰 단축어 위젯</summary>
    {!habit ? <p>오늘 화면에서 습관을 먼저 추가하세요.</p> : <>
      <p>습관마다 버튼 하나를 만들어요. 같은 날 여러 번 눌러도 체크는 유지돼요. PC가 꺼져 있을 때는 웹 앱에서 기록하세요.</p>
      <select aria-label="단축어 습관" value={habit.id} onChange={e => {setId(e.target.value); setKey(undefined);}}>
        {store.habits.map(h => <option value={h.id} key={h.id}>{h.name}</option>)}
      </select>
      {key && key.id === habit.id ? <>
        <p>아래 주소와 키를 설치 질문에 차례대로 붙여 넣으세요. 키는 설정 창을 닫으면 다시 볼 수 없어요.</p>
        <CopyField value={key.url} label="PC 주소"/>
        <CopyField value={key.token} label="습관 키" hidden/>
        <a href={downloads.shortcut} download className="primary">단축어 내려받기</a>
        <p>파일 앱에서 내려받은 파일을 열어 추가하세요. 홈 화면을 길게 누르고 편집 → 위젯 추가 → 단축어에서 선택하세요.</p>
        <p>키를 공유하지 마세요. PC의 연결 목록에서 언제든 해제할 수 있어요.</p>
      </> : <button className="secondary" disabled={busy} onClick={async () => {
        setBusy(true);
        setError("");
        try {
          const result = await request<{ token: string; url: string }>("widget", token, { habitId: habit.id });
          setKey({ ...result, id: habit.id });
        } catch (err) {
          setError(err instanceof Error ? err.message : "키를 만들 수 없어요.");
        } finally { setBusy(false); }
      }}>단축어 키 만들기</button>}
      {error && <p role="alert">{error}</p>}
    </>}
  </details>;
}

function Conflict({ lan }: { lan: Lan }) {
  const [error, setError] = useState(false);
  const conflict = lan.conflict!;
  return <div className="confirm">
    <h3>습관 {conflict.count}개를 확인해 주세요</h3>
    <p>같은 습관을 양쪽에서 다르게 수정했어요. 겹친 부분만 선택한 쪽을 유지합니다. 삭제와 수정이 겹치면 그 습관 전체에 적용돼요.</p>
    {[true, false].map(here => {
      const store = here ? conflict.local : conflict.remote.store;
      const title = here ? "이 화면" : "PC 파일";
      return <div key={title}>
        <strong>{title} · {store.habits.length}개</strong>
        <p>{store.habits.map(h => h.name + " " + Object.keys(h.fills).length + "알").join(", ") || "습관 없음"}</p>
        <div className="actions">
          <button className="text-action" onClick={() => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([JSON.stringify(store)], { type: "application/json" }));
            link.download = "포도밭-" + title + ".json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
          }}>백업 저장</button>
          <button className="secondary" onClick={() => {
            try { lan.resolveConflict(here); } catch { setError(true); }
          }}>{title} 우선</button>
        </div>
      </div>;
    })}
    {error && <p role="alert">선택을 저장하지 못했어요. 두 기록을 백업해 주세요.</p>}
  </div>;
}

export function LanSettings({ lan, store }: { lan: Lan; store: Store }) {
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  if (lan.role === "standalone") return null;
  if (!lan.token && lan.role === "phone") return <Join lan={lan}/>;
  return <>
    <section>
      <h3>우리 집 Wi-Fi 동기화</h3>
      <p role="status">{lan.label}</p>
      {lan.resetPC && <div className="confirm">
        <p>현재 기기의 습관을 새 PC에 보내 합칩니다. 먼저 백업하고 본인의 PC가 맞는지 확인하세요.</p>
        <button className="secondary" onClick={lan.resetPC}>이 PC와 새로 합치기</button>
      </div>}
      {!!lan.token && !lan.conflict && !lan.resetPC && <button className="secondary" onClick={lan.retry}>지금 동기화</button>}
      {lan.conflict && <Conflict lan={lan}/>}
    </section>
    {lan.role === "pc" && lan.token && <PcPairing token={lan.token} store={store}/>}
    {lan.token && <Widget token={lan.token} store={store}/>}
    {lan.role === "phone" && lan.token && <section>
      {confirm ? <div className="confirm">
        <p>이 기기의 단축어 키도 해제돼요. 브라우저의 기록은 남습니다.</p>
        <div className="actions">
          <button className="secondary" onClick={() => setConfirm(false)}>취소</button>
          <button className="danger" onClick={async () => {
            try {
              await request("disconnect", lan.token!);
              lan.connect(null);
            } catch { setError("PC에 연결한 후 다시 시도하세요."); }
          }}>연결 해제 확인</button>
        </div>
      </div> : <button className="text-action" onClick={() => setConfirm(true)}>이 기기 연결 해제</button>}
      {error && <p role="alert">{error}</p>}
    </section>}
  </>;
}
