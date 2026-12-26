import { parseStore, STORAGE_KEY, type Store } from "./scheduler";

export const DEVICE = STORAGE_KEY + "-lan-device";
export const CURSOR = STORAGE_KEY + "-lan-base";
export type Role = "pc" | "phone" | "standalone";
export type Snapshot = { server: string; revision: string; store: Store };

export function localRole(): Role {
  if (location.origin === "http://127.0.0.1:47831") return "pc";
  if (location.protocol === "https:" && location.port === "47832" &&
    /^(127\.0\.0\.1$|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname)) return "phone";
  return "standalone";
}

export function secret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export class RequestError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(action: string, token: string, body: object = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch("/api/" + action, {
      method: "POST", cache: "no-store", redirect: "error", credentials: "omit",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body), signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new RequestError(response.status, data.message);
    return data;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(0, "PC 프로그램과 같은 Wi-Fi에 연결됐는지 확인해 주세요.");
  } finally {
    clearTimeout(timeout);
  }
}

export function validateSnapshot(data: Snapshot): Snapshot {
  if (!/^[\w-]{43}$/.test(data.server) || !/^[0-9a-f]{64}$/.test(data.revision) || data.store?.version !== 2) {
    throw new Error("동기화 정보가 올바르지 않아요.");
  }
  return { server: data.server, revision: data.revision, store: parseStore(JSON.stringify(data.store)) };
}
