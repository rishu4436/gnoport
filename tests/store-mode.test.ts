import { afterEach, describe, expect, it } from "vitest";
import { openStore } from "@velport/database";

const previous = { ...process.env };

afterEach(() => {
  process.env = { ...previous };
});

function setNodeEnv(value: string): void {
  (process.env as Record<string, string>).NODE_ENV = value;
}

describe("store selection", () => {
  it("refuses memory storage in production", async () => {
    setNodeEnv("production");
    process.env.VELPORT_STORE = "memory";
    delete process.env.DATABASE_URL;
    await expect(openStore()).rejects.toThrow(/refused/);
  });

  it("requires a database URL in production", async () => {
    setNodeEnv("production");
    delete process.env.VELPORT_STORE;
    delete process.env.DATABASE_URL;
    await expect(openStore()).rejects.toThrow(/DATABASE_URL/);
  });
});
