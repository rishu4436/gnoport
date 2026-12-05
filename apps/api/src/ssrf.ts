import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal", "metadata.internal"]);

function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map((part) => Number(part));
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  }
  if (version === 6) {
    const lower = address.toLowerCase();
    return lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80");
  }
  return false;
}

export function assertPublicWebhookUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Webhook URL is invalid.");
  }
  if (url.username || url.password) throw new Error("Webhook URL cannot contain credentials.");
  if (url.protocol !== "https:") throw new Error("Webhook URLs must use HTTPS.");
  if (BLOCKED_HOSTS.has(url.hostname) || url.hostname.endsWith(".local") || url.hostname.endsWith(".internal")) {
    throw new Error("Webhook host is not allowed.");
  }
  if (isPrivateAddress(url.hostname)) throw new Error("Webhook host is a private address.");
  return url;
}
