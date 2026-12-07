import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const privateNetworks = new BlockList();
for (const [network, width] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) privateNetworks.addSubnet(network, width, "ipv4");
const globalIPv6 = new BlockList();
globalIPv6.addSubnet("2000::", 3, "ipv6");
privateNetworks.addSubnet("2001:db8::", 32, "ipv6");

function isPublicAddress(address: string): boolean {
  switch (isIP(address)) {
    case 4: return !privateNetworks.check(address, "ipv4");
    case 6: return globalIPv6.check(address, "ipv6") && !privateNetworks.check(address, "ipv6");
    default: return false;
  }
}

export function assertPublicWebhookUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.username || url.password) throw new Error("Webhook URL cannot contain credentials.");
  if (url.protocol !== "https:" || url.port) throw new Error("Webhook URLs must use HTTPS on port 443.");
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (!host.includes(".") && !isIP(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Webhook host must be public.");
  }
  if (isIP(host) && !isPublicAddress(host)) throw new Error("Webhook host is a private address.");
  return url;
}

export async function resolveWebhook(url: URL): Promise<{ address: string; family: number }> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = await lookup(host, { all: true });
  const selected = addresses[0];
  if (!selected || addresses.some(({ address }) => !isPublicAddress(address))) throw new Error("Webhook DNS did not resolve to public addresses.");
  return selected;
}
