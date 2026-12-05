import { createServer } from "./server.js";

const port = Number(process.env.PORT || 4000);
const app = await createServer({ origin: process.env.APP_ORIGIN || "http://localhost:3000", logger: true });
await app.listen({ port, host: "0.0.0.0" });
