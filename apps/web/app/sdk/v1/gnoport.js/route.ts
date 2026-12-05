import { loaderSource } from "@gnoport/widget-sdk";

export function GET() {
  const origin = process.env.APP_ORIGIN || "http://localhost:3000";
  return new Response(loaderSource(origin), {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=300" },
  });
}
