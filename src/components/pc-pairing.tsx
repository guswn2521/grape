import { useEffect, useMemo, useState } from "react";
import { request } from "@/lib/lan-client";
import { qrMatrix } from "@/lib/pairing-qr";
import type { Store } from "@/lib/scheduler";
import styles from "./pc-pairing.module.css";

type Entry = { id: string; kind: "device" | "widget"; habitId?: string; created: number };
type Admin = {
  fingerprint: string;
  phone: string;
  certificate: string;
  entries: Entry[];
  expires?: number;
  verify?: string;
};
type Invitation = { code: string; pin: string; expires: number };

function Qr({ value, label }: { value: string; label: string }) {
  const path = useMemo(() => qrMatrix(value).map((row, y) => row.map((dark, x) =>
    dark ? `M${x} ${y}h1v1h-1z` : "").join("")).join(""), [value]);
  return (
    <svg role="img" aria-label={label} viewBox="-4 -4 49 49" className={styles.qr} shapeRendering="crispEdges">
      <rect x="-4" y="-4" width="49" height="49" fill="white"/>
      <path d={path} fill="black"/>
    </svg>
  );
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : "PC에 연결하지 못했어요. 동기화 창을 확인해 주세요.";
}

export function PcPairing({ token, store }: { token: string; store: Store }) {
  const [admin, setAdmin] = useState<Admin>();
  const [invite, setInvite] = useState<Invitation>();
  const [verifiedCertificate, setVerifiedCertificate] = useState(false);
  const [revoking, setRevoking] = useState("");
  const [now, setNow] = useState(Date.now);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const [busy, setBusy] = useState(false);
  const expires = admin?.expires;
  const seconds = expires ? Math.max(0, Math.ceil((expires - now) / 1000)) : 0;

  useEffect(() => {
    if (!expires) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expires]);

  useEffect(() => {
    if (busy) return;
    let disposed = false;
    let timer: number;
    async function poll() {
      try {
        const result = await request<Admin>("admin", token);
        if (disposed) return;
        setPollError("");
        setAdmin(result);
        setNow(Date.now());
        if (invite && invite.expires !== result.expires) {
          setInvite(undefined);
          setNotice(invite.expires <= Date.now() ? "연결 시간이 지났어요. QR을 다시 만들어 주세요." : "이전 연결 요청이 끝났어요.");
        }
      } catch (reason) {
        if (disposed) return;
        setPollError(describe(reason));
      }
      timer = window.setTimeout(poll, 2000);
    }
    void poll();
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [token, busy, invite]);

  async function change(action: "invite" | "approve" | "cancel" | "revoke") {
    if (!admin || busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      if (action === "invite") {
        const issued = await request<Invitation>("invite", token);
        setVerifiedCertificate(false);
        setNow(Date.now());
        setInvite(issued);
        setAdmin({ ...admin, expires: issued.expires, verify: undefined });
      } else if (action === "revoke") {
        await request(action, token, { id: revoking });
        setRevoking("");
        setNotice("연결을 해제했어요. PC의 기록은 그대로예요.");
      } else {
        await request(action, token, action === "approve" ? { verify: admin.verify } : {});
        setInvite(undefined);
        setAdmin({ ...admin, expires: undefined, verify: undefined });
        setNotice(action === "approve" ? "기기 연결을 승인했어요." : "연결 요청을 취소했어요.");
      }
    } catch (reason) {
      setError(describe(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel}>
      <h3>아이폰 연결</h3>
      {!admin && !pollError && <p role="status">연결 상태를 확인하고 있어요.</p>}
      {admin && (seconds && (invite || admin.verify) ? (
        <div className={styles.steps}>
          <div className={styles.line}>
            <strong>{admin.verify ? "3. 번호 확인" : verifiedCertificate ? "2. 기기 연결" : "1. 인증서 설치"}</strong>
            <span role="timer">{Math.floor(seconds / 60)}분 {String(seconds % 60).padStart(2, "0")}초 남음</span>
          </div>
          {admin.verify ? <>
            <p role="status">아이폰에 표시된 확인 번호와 아래 여섯 자리가 모두 같을 때만 승인하세요.</p>
            <strong className={styles.number}>{admin.verify}</strong>
            <button type="button" className="primary" disabled={busy || !!pollError} onClick={() => change("approve")}>연결 승인</button>
          </> : invite && (verifiedCertificate ? <>
            <p>아이폰 카메라로 QR을 찍어 Safari에서 열고 연결을 요청하세요. 인증서 경고가 뜨면 중단하세요.</p>
            <Qr value={admin.phone + "/#pair=" + invite.code} label="아이폰 연결 QR 코드"/>
            <p>홈 화면 앱은 Safari와 저장 공간이 달라요. 홈 화면에서 쓸 경우 아래 주소를 홈 화면에 추가하고, 거기서 앱을 열어 설정에 8자리 연결 번호를 입력하세요.</p>
            <code className={styles.address}>{admin.phone}</code>
            <strong className={styles.number} aria-label="연결 번호">{invite.pin}</strong>
            <button type="button" className="text-action" onClick={() => setVerifiedCertificate(false)}>인증서 다시 보기</button>
          </> : <>
            <p>이 PC를 처음 연결할 때만 아이폰 카메라로 QR을 찍고 Safari에서 인증서를 받으세요.</p>
            <Qr value={admin.certificate} label="아이폰 인증서 설치 QR 코드"/>
            <p>설정 → 프로파일이 다운로드됨에서 OneGrape 인증서의 SHA-256 지문을 확인하세요. 아래 값과 다르거나 확인할 수 없으면 설치하지 마세요.</p>
            <code className={styles.fingerprint}>{admin.fingerprint.replaceAll(":", " ").match(/.{1,24}/g)?.join("\n")}</code>
            <p>인증서 신뢰는 아이폰 전체에 적용돼요. 지문이 일치하면 설치 후 설정 → 일반 → 정보 → 인증서 신뢰 설정에서 해당 OneGrape 인증서만 신뢰하세요.</p>
            <button type="button" className="primary" onClick={() => setVerifiedCertificate(true)}>인증서 확인 완료</button>
          </>)}
          <button type="button" className="text-action" disabled={busy} onClick={() => change("cancel")}>연결 취소</button>
        </div>
      ) : <>
        <p>아이폰을 이 PC와 같은 집 Wi-Fi에 연결하세요. QR과 연결 번호는 5분 동안만 쓸 수 있어요. 다른 사람에게 공유하지 마세요.</p>
        {seconds > 0 && <p>진행 중인 요청이 있어요. 새 QR을 만들면 이전 요청은 취소돼요.</p>}
        <button type="button" className="primary" disabled={busy || !!pollError} onClick={() => change("invite")}>QR 만들기</button>
        {seconds > 0 && <button type="button" className="text-action" disabled={busy} onClick={() => change("cancel")}>연결 취소</button>}
      </>)}
      {(error || pollError) && <p role="alert">{error || pollError}</p>}
      {notice && <p role="status">{notice}</p>}
      {!!admin?.entries.length && <details className={styles.entries}>
        <summary>연결된 기기와 단축어 키 {admin.entries.length}개</summary>
        {admin.entries.map(entry => {
          const device = entry.kind === "device";
          const label = device ? "연결 기기" : (store.habits.find(h => h.id === entry.habitId)?.name ?? "습관") + " 단축어";
          return (
            <div className={styles.entry} key={entry.id}>
              <div className={styles.line}>
                <div><strong>{label}</strong><small>{new Date(entry.created).toLocaleString("ko-KR")}</small></div>
                {revoking !== entry.id && <button type="button" className="text-action" disabled={busy} onClick={() => setRevoking(entry.id)}>해제</button>}
              </div>
              {revoking === entry.id && <div className="confirm">
                <p>{device ? "이 기기에서 발급한 단축어 키도 함께 해제돼요. 기기에 저장된 기록은 남아요." : "이 키로는 더 이상 포도알을 채울 수 없어요."}</p>
                <div className="actions">
                  <button type="button" className="secondary" disabled={busy} onClick={() => setRevoking("")}>취소</button>
                  <button type="button" className="danger" disabled={busy} onClick={() => change("revoke")}>해제 확인</button>
                </div>
              </div>}
            </div>
          );
        })}
      </details>}
    </section>
  );
}
