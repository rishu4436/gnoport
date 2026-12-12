import { createServer } from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";

const port = Number(process.env.PORT || 3010);
const host = process.env.HOST || "127.0.0.1";
const widgetId = process.env.VELPORT_WIDGET_ID || "";
const webOrigin = new URL(process.env.VELPORT_WEB_ORIGIN || "http://localhost:3000").origin;
if (!/^https?:\/\//.test(webOrigin)) throw new Error("Specify the VELPORT web origin.");
const mode = process.env.VELPORT_MODE === "floating" ? "floating" : "inline";
const widget = /^[A-Za-z0-9_-]+$/.test(widgetId)
  ? `<script src="${webOrigin}/sdk/v1/velport.js" data-widget-id="${widgetId}" data-mode="${mode}" defer></script>`
  : "<p>Set VELPORT_WIDGET_ID to your widget ID, add this host in Widget Studio, then restart the demo.</p>";

const read = file => readFileSync(new URL(file, import.meta.url));
const html = read("index.html").toString().replace("<!-- widget -->", widget)
  .replaceAll("{{mode}}", mode).replaceAll("{{velport}}", webOrigin);
const files = new Map([
  ["/", ["text/html; charset=utf-8", html]],
  ["/health", ["application/json", '{"ok":true}']],
  ["/coast.webp", ["image/webp", read("coast.webp")]],
  ["/mark.svg", ["image/svg+xml", read("mark.svg")]],
  ["/harbor.css", ["text/css; charset=utf-8", read("harbor.css")]],
  ["/harbor.js", ["application/javascript; charset=utf-8", read("harbor.js")]],
]);
for (const file of ["geist-latin-wght-normal.woff2","fraunces-latin-standard-normal.woff2","fraunces-latin-standard-italic.woff2","Fraunces-LICENSE.txt","Geist-LICENSE.txt"]) {
  files.set("/fonts/" + file, [file.endsWith(".txt") ? "text/plain" : "font/woff2", read("fonts/" + file)]);
}
const film = new URL("checkout.mp4", import.meta.url);
const size = statSync(film).size;
function serveFilm(req, res) {
  const range = req.headers.range;
  const match = range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = match ? Number(match[1]) : 0;
  const end = match?.[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end || start >= size) {
    res.writeHead(416, { "content-range": "bytes */" + size });
    res.end();
    return;
  }
  res.writeHead(match ? 206 : 200, {
    "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=3600",
    "content-length": end - start + 1,
    ...(match ? { "content-range": "bytes " + start + "-" + end + "/" + size } : {}),
  });
  if (req.method === "HEAD") return res.end();
  const stream = createReadStream(film, { start, end });
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}
createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/checkout.mp4" && ["GET","HEAD"].includes(req.method)) return serveFilm(req, res);
  const file = files.get(path);
  if (!file) { res.writeHead(404); res.end("Not found"); return; }
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); res.end(); return; }
  res.writeHead(200, {
    "content-type": file[0],
    "cache-control": path.endsWith(".webp") || path.endsWith(".woff2") ? "public, max-age=86400" : "no-cache",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin",
    "content-security-policy": `default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self' ${webOrigin}; frame-src ${webOrigin}; style-src 'self' 'unsafe-inline'; img-src 'self' data:`,
  });
  res.end(file[1]);
}).listen(port, host, () => console.log(`Harbor listening at http://${host}:${port}`));
