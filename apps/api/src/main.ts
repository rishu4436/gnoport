import { openStore } from "@velport/database";
import { createServer } from "./server.js";

const port = Number(process.env.PORT || 4000);
const store = await openStore();
const app = await createServer({ store, origin: process.env.APP_ORIGIN || process.env.VELPORT_ORIGIN || "http://localhost:3000", logger: true });
await app.listen({ port, host: "0.0.0.0" });
