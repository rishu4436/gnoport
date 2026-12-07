import { createHmac } from "node:crypto";
import { request } from "node:https";
import { assertPublicWebhookUrl, resolveWebhook } from "./ssrf.js";

export function webhookSignature(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

async function sendWebhook(rawUrl: string, body: string, signature: string): Promise<boolean> {
  const url = assertPublicWebhookUrl(rawUrl);
  const address = await resolveWebhook(url);
  return new Promise((resolve, reject) => {
    const delivery = request(url, {
      method: "POST",
      agent: false,
      signal: AbortSignal.timeout(5_000),
      headers: {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
        "x-velport-signature": signature,
      },
      // Keep the validated address for the socket while TLS verifies the URL host.
      lookup(_host, options, callback) {
        if (options.all) callback(null, [address]);
        else callback(null, address.address, address.family);
      },
    }, (response) => {
      resolve((response.statusCode ?? 0) >= 200 && (response.statusCode ?? 0) < 300);
      response.destroy();
    });
    delivery.once("error", reject);
    delivery.end(body);
  });
}

export async function deliverWebhooks(input: {
  secret: string | undefined;
  hooks: readonly { url: string }[];
  body: string;
}): Promise<{ delivered: number; unsigned: boolean }> {
  if (!input.secret) return { delivered: 0, unsigned: true };
  const signature = webhookSignature(input.secret, input.body);
  const results = await Promise.allSettled(input.hooks.map(({ url }) => sendWebhook(url, input.body, signature)));
  return { delivered: results.filter((result) => result.status === "fulfilled" && result.value).length, unsigned: false };
}
