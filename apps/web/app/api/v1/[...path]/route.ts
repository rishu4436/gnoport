type Context = { params: Promise<{ path: string[] }> };

async function forward(request: Request, { params }: Context): Promise<Response> {
  const { path } = await params;
  if (path.some((segment) => segment === "." || segment === ".." || segment.includes("/"))) {
    return Response.json({ error: "Invalid API path." }, { status: 400 });
  }
  const origin = process.env.VELPORT_API_URL ?? "http://127.0.0.1:4000";
  const target = new URL(`/v1/${path.map(encodeURIComponent).join("/")}${new URL(request.url).search}`, origin);
  const headers = new Headers();
  for (const key of ["content-type", "cookie", "origin", "x-velport-parent", "authorization"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  // Railway sets X-Real-IP at its edge. Only our loopback Fastify listener
  // accepts this normalized identity, authenticated with a per-boot key.
  if (process.env.RAILWAY_ENVIRONMENT_ID && process.env.VELPORT_GATEWAY_KEY) {
    const client = request.headers.get("x-real-ip");
    if (client) {
      headers.set("x-velport-client", client);
      headers.set("x-velport-gateway", process.env.VELPORT_GATEWAY_KEY);
    }
  }
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.text(),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(22_000),
    });
    const responseHeaders = new Headers({ "cache-control": "no-store" });
    const contentType = upstream.headers.get("content-type");
    if (contentType) responseHeaders.set("content-type", contentType);
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ error: "VELPORT’s API is temporarily unreachable." }, { status: 502 });
  }
}

export { forward as GET, forward as POST };
