import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const runtime = process.argv[2];
if (!runtime) throw new Error("Node.js 24.24.0 Windows x64 폴더를 지정하세요.");
// https://nodejs.org/dist/v24.24.0/SHASUMS256.txt  win-x64/node.exe
const exe = readFileSync(join(runtime, "node.exe"));
if (createHash("sha256").update(exe).digest("hex") !== "48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e") {
  throw Error("공식 Windows x64 실행 파일과 일치하지 않습니다.");
}
if (!readFileSync("out/index.html", "utf8").includes('href="/manifest.webmanifest"')) {
  throw Error("기본 경로로 pnpm build를 먼저 실행하세요.");
}
const work = mkdtempSync(join(tmpdir(), "one-grape-pack-"));
const folder = join(work, "OneGrape");
const target = resolve("build/OneGrape-Windows-x64.zip");
function textFile(path, text) {
  writeFileSync(join(folder, path), "\uFEFF" + text.replace(/\r?\n/g, "\r\n"));
}
try {
  for (const part of ["lan", "runtime", "src/lib", "windows", "docs", "out/_next"]) {
    mkdirSync(join(folder, part), { recursive: true });
  }
  for (const path of ["lan/journal.mjs", "lan/static.mjs", "lan/server.mjs", "src/lib/scheduler.ts",
    "out/index.html", "out/sw.js", "out/manifest.webmanifest", "out/grape-check.shortcut",
    "out/apple-touch-icon.png", "out/icon-192.png", "out/icon-512.png", "out/icon.svg", "out/grapes.webp"]) {
    copyFileSync(path, join(folder, path));
  }
  cpSync("out/_next/static", join(folder, "out/_next/static"), { recursive: true });
  textFile("windows/start.ps1", readFileSync("windows/start.ps1", "utf8").replace(/^\uFEFF/, ""));
  writeFileSync(join(folder, "windows/start.cmd"), readFileSync("windows/start.cmd", "utf8").replace(/\r?\n/g, "\r\n"));
  writeFileSync(join(folder, "runtime/node.exe"), exe);
  copyFileSync(join(runtime, "LICENSE"), join(folder, "runtime/LICENSE"));
  const guide = readFileSync("docs/windows-guide.md", "utf8");
  const widget = readFileSync("docs/iphone-shortcut.md", "utf8").split("## 개발용 검증")[0].replace("../public/", "../out/");
  textFile("docs/windows-guide.md", guide);
  textFile("docs/iphone-shortcut.md", widget);
  textFile("START-HERE.txt", [guide, widget].join("\n\n").replaceAll("**", "").replaceAll("`", ""));
  execFileSync("zip", ["-q", "-X", "-r", "release.zip", "OneGrape"], { cwd: work });
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(work, "release.zip"), target);
  console.log(target);
} finally {
  rmSync(work, { recursive: true, force: true });
}
