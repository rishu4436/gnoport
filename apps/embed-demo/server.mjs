import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const port = Number(process.env.PORT || 3010);
const projectId = process.env.VELPORT_PROJECT_ID || "";
const widgetId = process.env.VELPORT_WIDGET_ID || "";
const webOrigin = (process.env.VELPORT_WEB_ORIGIN || "http://localhost:3000").replace(/\/$/, "");
const safeId = /^[A-Za-z0-9_-]+$/;
const widget = safeId.test(projectId) && safeId.test(widgetId)
  ? `<velport-widget project-id="${projectId}" widget-id="${widgetId}" theme="dark"></velport-widget>`
  : "<p>Set VELPORT_PROJECT_ID and VELPORT_WIDGET_ID to the project and widget created on the API. This page does not ship a local memory-store id.</p>";
const html = readFileSync(new URL("./index.html", import.meta.url), "utf8")
  .replaceAll("__VELPORT_WEB_ORIGIN__", webOrigin)
  .replace("<!-- widget -->", widget);
createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
}).listen(port, "127.0.0.1", () => {
  console.log(`embed demo http://127.0.0.1:${port}`);
});
