import { createServer as http } from "node:http";
import { createServer as https } from "node:https";
import { X509Certificate } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import { parseArgs } from "node:util";
import { JournalError, MAX_BYTES, openJournal } from "./journal.mjs";
import { staticHandler } from "./static.mjs";

const { values } = parseArgs({ options: {
  ip: { type: "string" }, data: { type: "string" }, open: { type: "boolean" },
  "test-loopback": { type: "boolean" },
} });
const local = "127.0.0.1";
const ip = values.ip;
const testing = values["test-loopback"] && ip === local;
const adapter = Object.values(networkInterfaces()).flat().find(n => n.address === ip);
if (!values.data || !ip || !isIPv4(ip) || !adapter ||
  (!testing && !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip))) {
  throw Error("이 PC의 사설 네트워크 주소와 데이터 폴더를 지정하세요.");
}
const netmask = adapter.netmask.split(".").map(Number);
const subnet = ip.split(".").map((part, index) => Number(part) & netmask[index]);
function sameNetwork(address) {
  return isIPv4(address) && address.split(".").every((part, index) => (Number(part) & netmask[index]) === subnet[index]);
}
const folder = resolve(values.data);
const load = name => readFileSync(join(folder, name));
const cert = load("ca.cer");
const fingerprint = new X509Certificate(cert).fingerprint256;
const tls = {
  pfx: load("server.pfx"),
  passphrase: load("server-password.txt").toString("utf8").trim(),
  minVersion: "TLSv1.2",
};
const urls = {
  desktop: "http://" + local + ":47831",
  phone: "https://" + ip + ":47832",
  certificate: "http://" + ip + ":47833",
};
const serveStatic = await staticHandler();
const journal = openJournal(folder);

function allow(request, response, origin) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const host = new URL(origin).host;
  if ((origin !== urls.desktop && !sameNetwork(request.socket.remoteAddress)) ||
    request.headers.host !== host || (request.headers.origin && request.headers.origin !== origin)) {
    response.writeHead(403).end();
    return false;
  }
  return true;
}

async function bodyOf(request) {
  const chunks = [];
  let size = 0;
  const limit = request.url === "/api/sync" ? MAX_BYTES + 2048 : 4096;
  for await (const part of request) {
    size += part.length;
    if (size > limit) throw new JournalError(413, "요청이 너무 커요.");
    chunks.push(part);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new JournalError(400, "잘못된 요청이에요."); }
}

function handler(desktop) {
  const origin = desktop ? urls.desktop : urls.phone;
  return async (request, response) => {
    if (!allow(request, response, origin)) return;
    if (!request.url.startsWith("/api/")) return serveStatic(request, response);
    const action = request.url.slice(5);
    const shortcut = action === "shortcut";
    const type = shortcut ? "text/plain; charset=utf-8" : "application/json; charset=utf-8";
    response.setHeader("Content-Type", type);
    try {
      if (request.method !== "POST" || !/^application\/json($|;)/i.test(request.headers["content-type"] || "") ||
        (!shortcut && request.headers.origin !== origin)) {
        throw new JournalError(403, "허용되지 않는 요청이에요.");
      }
      const body = await bodyOf(request);
      const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization || "")?.[1];
      const result = journal.api(action, body, token, desktop);
      if (action === "admin") Object.assign(result, { fingerprint, phone: urls.phone, certificate: urls.certificate + "/grape.cer" });
      if (action === "widget") result.url = urls.phone + "/api/shortcut";
      response.end(shortcut ? result : JSON.stringify(result));
    } catch (error) {
      const known = error instanceof JournalError;
      response.statusCode = known ? error.status : 500;
      const message = known ? error.message : "PC 기록 파일을 읽거나 저장하지 못했어요. 원본과 백업을 확인해 주세요.";
      response.end(shortcut ? message : JSON.stringify({ message }));
    }
  };
}

function start(server, port, address) {
  server.requestTimeout = 15000;
  return new Promise((done, fail) => server.once("error", fail).listen(port, address, done));
}
try {
  await start(http(handler(true)), 47831, local);
  await start(https(tls, handler(false)), 47832, ip);
  await start(http((request, response) => {
    if (!allow(request, response, urls.certificate)) return;
    if (request.method !== "GET" || request.url !== "/grape.cer" || !journal.inviting()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "application/x-x509-ca-cert", "Content-Disposition": 'attachment; filename="grape.cer"' });
    response.end(cert);
  }), 47833, ip);
} catch (error) {
  console.error("서버를 열지 못했습니다. 이미 실행 중인지 확인하세요.", error.code);
  process.exit(1);
}
const url = urls.desktop + "/#owner=" + journal.owner;
console.log("오늘도 한 알 · 이 창을 열어 두세요. 종료는 Ctrl+C");
console.log("PC 전용 주소입니다. 복사해 다른 사람에게 보내지 마세요.\n" + url);
if (values.open && process.platform === "win32") {
  const child = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore" });
  child.on("error", () => console.error("위 주소를 이 PC에서 열어 주세요."));
  child.unref();
}
