"use client";

import { useEffect, useSyncExternalStore } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallState = {
  offline: string;
  installed: boolean;
  prompt?: InstallPrompt;
};

const initial: InstallState = { offline: "오프라인 사용을 준비하고 있어요.", installed: false };
const failed = "오프라인 준비를 마치지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.";
const ready = "인터넷이 없어도 기록할 수 있어요.";

// The browser may offer installation before the settings dialog opens.
let state = initial;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function update(change: Partial<InstallState>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

async function setupOffline() {
  if (process.env.NODE_ENV !== "production") {
    update({ offline: "오프라인 사용은 배포 버전에서 지원해요." });
    return;
  }
  if (!("serviceWorker" in navigator)) {
    update({ offline: "현재 브라우저에서는 오프라인 사용이 제한돼요." });
    return;
  }
  try {
    const workerUrl = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/sw.js";
    const registration = await navigator.serviceWorker.register(workerUrl, { updateViaCache: "none" });
    if (registration.active) {
      update({ offline: ready });
      return;
    }

    const worker = registration.installing || registration.waiting;
    if (!worker) {
      update({ offline: failed });
      return;
    }
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") update({ offline: ready });
      if (worker.state === "redundant") update({ offline: failed });
    });
  } catch {
    update({ offline: failed });
  }
}

export function OfflineSetup() {
  useEffect(() => {
    function offer(event: Event) {
      event.preventDefault();
      update({ prompt: event as InstallPrompt });
    }
    function installed() {
      update({ installed: true, prompt: undefined });
    }
    if (window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && navigator.standalone)) {
      installed();
    }
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    void setupOffline();
    return () => {
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return null;
}

export function InstallPanel() {
  const { offline, installed, prompt } = useSyncExternalStore(subscribe, () => state, () => initial);

  async function install() {
    if (!prompt) return;
    update({ prompt: undefined });
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") update({ installed: true });
    } catch {
      // Some browsers expire the prompt. The manual instructions stay available.
    }
  }

  return (
    <section aria-label="앱 설치와 오프라인 사용" style={{ display: "grid", gap: 8 }}>
      <h3>{installed ? "홈 화면에 앱이 추가됐어요" : "홈 화면에 추가"}</h3>
      <p role="status">{offline}</p>
      {!installed && (prompt ? (
        <button type="button" className="secondary" onClick={install}>앱 설치하기</button>
      ) : (
        <p>아이폰에서는 Safari의 공유 메뉴에서 ‘홈 화면에 추가’를, 안드로이드에서는 Chrome 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요.</p>
      ))}
    </section>
  );
}
