import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

// Build the list after next export so chunk names always match the exported HTML.
function assets(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile() && !file.name.endsWith(".map") && !file.name.startsWith("."))
    .map((file) => relative(directory, join(file.parentPath, file.name)).replaceAll("\\", "/"));
}

const manifest = {
  build: readFileSync(".next/BUILD_ID", "utf8").trim(),
  files: ["./", ...assets("public"), ...assets("out/_next/static").map((file) => "_next/static/" + file)],
};
const worker = readFileSync("scripts/offline-worker.js", "utf8");
writeFileSync("out/sw.js", `self.offlineManifest = ${JSON.stringify(manifest)};\n${worker}`);
