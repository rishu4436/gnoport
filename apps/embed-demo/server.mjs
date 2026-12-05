import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const port = Number(process.env.PORT || 3010);
const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
}).listen(port, "127.0.0.1", () => {
  console.log(`embed demo http://127.0.0.1:${port}`);
});
