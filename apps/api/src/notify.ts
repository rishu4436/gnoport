import { createHmac } from "node:crypto";

export function webhookSignature(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export async function deliverWebhooks(input: {
  secret: string | undefined;
  hooks: readonly { url: string }[];
  body: string;
  fetchImpl?: typeof fetch;
}): Promise<{ delivered: number; unsigned: boolean }> {
  const fetchImpl = input.fetchImpl ?? fetch;
  let delivered = 0;
  for (const hook of input.hooks) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (input.secret) headers["x-velport-signature"] = webhookSignature(input.secret, input.body);
    const response = await fetchImpl(hook.url, { method: "POST", headers, body: input.body });
    if (response.ok) delivered += 1;
  }
  return { delivered, unsigned: !input.secret };
}
