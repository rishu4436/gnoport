import { afterAll, describe, expect, it } from "vitest";
import { createServer } from "../apps/api/src/server.js";
import { MemoryStore } from "@velport/database";

const store = new MemoryStore();
const app = await createServer({ store, origin: "http://localhost:3000" });

describe("API", () => {
  afterAll(async () => {
    await app.close();
  });

  it("reports health without a fabricated fee", async () => {
    const response = await app.inject({ method: "GET", url: "/v1/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ ok: true, executionFeeBps: 0 });
  });

  it("registers a project and isolates widget edits", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/v1/projects",
      payload: {
        name: "Harbor",
        ownerAddress: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
        chainId: "onyx-1",
        description: "A test project record.",
        category: "Infrastructure",
      },
    });
    expect(created.statusCode).toBe(201);
    const project = created.json().project;
    expect(project.verification).toBe("registered");
    const denied = await app.inject({
      method: "POST",
      url: "/v1/widgets",
      payload: { projectId: project.id, address: "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae", origins: ["https://example.com"] },
    });
    expect(denied.statusCode).toBe(403);
    const widget = await app.inject({
      method: "POST",
      url: "/v1/widgets",
      payload: { projectId: project.id, address: project.ownerAddress, origins: ["https://harbor.example"] },
    });
    expect(widget.statusCode).toBe(201);
    const link = await app.inject({
      method: "POST",
      url: "/v1/links",
      payload: { projectId: project.id, address: project.ownerAddress, mode: "buy" },
    });
    expect(link.json().autoExecute).toBe(false);
  });

  it("rejects a sign-in proof that is not a real Adena signature", async () => {
    const challenge = await app.inject({
      method: "POST",
      url: "/v1/auth/challenge",
      payload: { address: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5", chainId: "onyx-1" },
    });
    const issued = challenge.json() as { message: string };
    const verify = await app.inject({
      method: "POST",
      url: "/v1/auth/verify",
      payload: {
        address: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
        chainId: "onyx-1",
        message: issued.message,
        proof: { signed: {}, signature: { signature: "not-a-signature" } },
      },
    });
    expect(verify.statusCode).toBe(401);
  });

  it("blocks private webhook destinations", async () => {
    const project = store.createProject({
      name: "Webhook",
      slug: "webhook-lab",
      description: "",
      category: "Infrastructure",
      website: "",
      ownerAddress: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      chainId: "onyx-1",
      visibility: "unlisted",
    });
    store.members.get(project.id)?.set(project.ownerAddress, "developer");
    const response = await app.inject({
      method: "POST",
      url: "/v1/webhooks",
      payload: { projectId: project.id, address: project.ownerAddress, url: "https://127.0.0.1/hook" },
    });
    expect(response.statusCode).toBe(400);
  });
});
