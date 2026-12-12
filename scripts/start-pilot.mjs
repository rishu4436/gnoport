import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

const origin = process.env.APP_ORIGIN || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "");
const webPort = Number(process.env.PORT ?? 3000);
const apiPort = Number(process.env.VELPORT_INTERNAL_API_PORT ?? 4000);
if (!origin || !process.env.DATABASE_URL) throw new Error("The pilot requires APP_ORIGIN and DATABASE_URL.");
if (![webPort, apiPort].every((port) => Number.isInteger(port) && port > 0 && port < 65536) || webPort === apiPort) {
  throw new Error("The web and API require different valid ports.");
}

const env = { ...process.env, VELPORT_GATEWAY_KEY: randomBytes(32).toString("hex"), NODE_ENV: "production", APP_ORIGIN: new URL(origin).origin };
const children = new Set();
let stopping = false;

function shutdown(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => {
    for (const child of children) child.kill("SIGKILL");
  }, 10_000).unref();
}

function start(name, args, options = {}) {
  const child = spawn(process.execPath, args, { stdio: "inherit", env: { ...env, ...options } });
  children.add(child);
  child.on("error", (error) => {
    console.error(`${name} could not start:`, error.message);
    children.delete(child);
    shutdown(1);
  });
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`${name} stopped (${code ?? signal}).`);
      shutdown(code || 1);
    }
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const apiOrigin = `http://127.0.0.1:${apiPort}`;
start("API", ["--import", "tsx", "apps/api/src/main.ts"], { PORT: String(apiPort), VELPORT_API_HOST: "127.0.0.1" });

let ready = false;
for (let attempt = 0; attempt < 60 && !stopping; attempt += 1) {
  const response = await fetch(`${apiOrigin}/v1/health`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
  if (response?.ok) {
    await response.body?.cancel();
    ready = true;
    break;
  }
  await delay(1000);
}
if (!stopping && !ready) {
  console.error("The API did not become ready.");
  shutdown(1);
}
if (!stopping) {
  start("Worker", ["--import", "tsx", "apps/worker/src/index.ts"]);
  start("Web", ["node_modules/next/dist/bin/next", "start", "apps/web", "--hostname", "0.0.0.0", "--port", String(webPort)], {
    VELPORT_API_URL: apiOrigin,
  });
}
