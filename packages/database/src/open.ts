import { MemoryStore } from "./memory.js";
import { PostgresStore } from "./postgres.js";

export type ProductStore = MemoryStore | PostgresStore;

export function executionDisabled(): boolean {
  return process.env.VELPORT_DISABLE_EXECUTION === "1" || process.env.VELPORT_DISABLE_EXECUTION === "1";
}

export function networkOverride(): string | undefined {
  return process.env.VELPORT_NETWORK || process.env.VELPORT_NETWORK;
}

/**
 * Production refuses to boot without DATABASE_URL.
 * Memory storage is available only when VELPORT_STORE=memory and NODE_ENV is not production.
 */
export async function openStore(): Promise<ProductStore> {
  const memoryRequested = process.env.VELPORT_STORE === "memory" || process.env.VELPORT_STORE === "memory";
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.NODE_ENV === "production") {
    if (memoryRequested) throw new Error("Memory storage is refused when NODE_ENV=production.");
    if (!databaseUrl) throw new Error("DATABASE_URL is required when NODE_ENV=production.");
    return PostgresStore.connect(databaseUrl);
  }
  if (databaseUrl && !memoryRequested) return PostgresStore.connect(databaseUrl);
  return new MemoryStore();
}
