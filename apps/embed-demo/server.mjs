import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const port = Number(process.env.PORT || 3010);
const widgetId = process.env.VELPORT_WIDGET_ID || "";
const webOrigin = new URL(process.env.VELPORT_WEB_ORIGIN || "http://localhost:3000").origin;
if (!/^https?:\/\//.test(webOrigin)) throw new Error("Specify the VELPORT web origin.");
const mode = process.env.VELPORT_MODE === "floating" ? "floating" : "inline";
const widget = /^[A-Za-z0-9_-]+$/.test(widgetId)
  ? `<script src="${webOrigin}/sdk/v1/velport.js" data-widget-id="${widgetId}" data-mode="${mode}" defer></script>`
  : "<p>Add this website to your allowed websites in Widget Studio. Set VELPORT_WIDGET_ID to your saved widget ID and restart this demo.</p>";
const html = readFileSync(new URL("./index.html", import.meta.url), "utf8").replace("<!-- widget -->", widget);
createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
}).listen(port, "127.0.0.1", () => {
  console.log(`embed demo http://127.0.0.1:${port}`);
});
