import { openStore } from "@velport/database";
import { createServer } from "./server.js";
import { seedOnyxDemo } from "./onyx-demo.js";

const port = Number(process.env.PORT || 4000);
const store = await openStore();
const origin = process.env.APP_ORIGIN || process.env.VELPORT_ORIGIN || "http://localhost:3000";
if (process.env.VELPORT_SEED_ONYX_DEMO === "1") await seedOnyxDemo(store, origin);
const app = await createServer({ store, origin, logger: true, gatewayKey: process.env.VELPORT_GATEWAY_KEY });
await app.listen({ port, host: process.env.VELPORT_API_HOST || "0.0.0.0" });
