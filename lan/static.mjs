import { readFile, readdir } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json", ".woff2": "font/woff2",
  ".shortcut": "application/x-apple-shortcut", ".zip": "application/zip", ".txt": "text/plain; charset=utf-8",
};

// The export is the only public directory. Never resolve a request path on disk.
export async function staticHandler() {
  const files = new Map();
  for (const file of await readdir("out", { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    files.set("/" + relative("out", path).replaceAll("\\", "/"), path);
  }
  return async (request, response) => {
    const url = request.url.split("?")[0];
    const path = files.get(url.endsWith("/") ? url + "index.html" : url);
    if (!path || !["GET", "HEAD"].includes(request.method)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const bytes = await readFile(path);
      if (path.endsWith(".shortcut")) response.setHeader("Content-Disposition", 'attachment; filename="grape-check.shortcut"');
      response.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream", "Cache-Control": "no-cache" });
      response.end(bytes);
    } catch {
      response.writeHead(404).end();
    }
  };
}
