// Preview the exported files, including the generated offline worker, on loopback only.
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
};
const files = new Map();
for (const file of await readdir("out", { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  files.set("/" + relative("out", path).replaceAll("\\", "/"), path);
}

const port = Number(process.env.PORT || 3000);
createServer(async (request, response) => {
  const url = request.url.split("?")[0];
  const path = files.get(url === "/" ? "/index.html" : url);
  if (!path || !["GET", "HEAD"].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(path);
    response.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream", "Cache-Control": "no-cache" });
    response.end(bytes);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, "127.0.0.1", () => console.log(`오늘도 한 알   http://127.0.0.1:${port}/`));
