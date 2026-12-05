import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { afterAll, describe, expect, it } from "vitest";
import { openStore, PostgresStore } from "@velport/database";
import { createServer } from "../apps/api/src/server.js";

const port = 54329;
const ownerA = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
const ownerB = "g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae";

describe("postgres persistence", () => {
  let directory = "";
  let embedded: EmbeddedPostgres | undefined;
  const url = `postgres://velport:velport@127.0.0.1:${port}/velport`;

  afterAll(async () => {
    if (embedded) await embedded.stop();
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("keeps isolated project records after the connection closes", async () => {
    directory = await mkdtemp(path.join(tmpdir(), "velport-pg-"));
    embedded = new EmbeddedPostgres({
      databaseDir: directory,
      port,
      user: "velport",
      password: "velport",
      persistent: true,
    });
    await embedded.initialise();
    await embedded.start();
    await embedded.createDatabase("velport");

    const first = await PostgresStore.connect(url);
    const alpha = await first.createProject({
      name: "Alpha",
      slug: "alpha",
      description: "first",
      category: "Infrastructure",
      website: "",
      ownerAddress: ownerA,
      chainId: "onyx-1",
      visibility: "public",
    });
    const beta = await first.createProject({
      name: "Beta",
      slug: "beta",
      description: "second",
      category: "DeFi",
      website: "",
      ownerAddress: ownerB,
      chainId: "onyx-1",
      visibility: "unlisted",
    });
    await expect(first.assertRole(alpha.id, ownerB, ["owner", "admin"])).rejects.toThrow(/cannot/);
    const widget = await first.saveWidget({
      projectId: alpha.id,
      name: "Buy",
      primaryColor: "#39E8B4",
      backgroundColor: "#080C14",
      textColor: "#F4F7FA",
      theme: "dark",
      radius: 8,
      inputToken: "gno.land/r/gnoland/wugnot.wugnot",
      outputToken: "gno.land/r/gnoswap/gns.GNS",
      slippageBps: 50,
      origins: ["http://127.0.0.1:3010"],
      mode: "swap",
    });
    const link = await first.createLink({
      projectId: alpha.id,
      mode: "buy",
      inputToken: "",
      outputToken: "",
      amount: null,
      referral: "widget",
    });
    await first.track(alpha.id, "quote");
    await first.close();

    const second = await PostgresStore.connect(url);
    const found = await second.findProject("alpha");
    expect(found?.id).toBe(alpha.id);
    expect(await second.findProject("beta")).toMatchObject({ id: beta.id, visibility: "unlisted" });
    expect((await second.listPublicProjects()).map((project) => project.slug)).toEqual(["alpha"]);
    expect((await second.getWidget(widget.id))?.version).toBe(1);
    expect((await second.visitLink(link.code))?.visits).toBe(1);
    expect(await second.projectAnalytics(alpha.id)).toMatchObject({ events: 1 });
    await expect(second.createProject({
      name: "Again",
      slug: "alpha",
      description: "",
      category: "Infrastructure",
      website: "",
      ownerAddress: ownerA,
      chainId: "onyx-1",
      visibility: "public",
    })).rejects.toThrow(/already registered/);
    const env = process.env as Record<string, string | undefined>;
    const previousNodeEnv = env.NODE_ENV;
    const previousDatabaseUrl = env.DATABASE_URL;
    env.NODE_ENV = "production";
    env.DATABASE_URL = url;
    delete env.VELPORT_STORE;
    const production = await openStore();
    if (!(production instanceof PostgresStore)) throw new Error("Production opened a memory store.");
    const firstServer = await createServer({ store: production, origin: "http://localhost:3000" });
    const during = await firstServer.inject({ method: "GET", url: "/v1/projects/alpha" });
    expect(during.statusCode).toBe(200);
    await firstServer.close();
    await production.close();
    const restarted = await openStore();
    if (!(restarted instanceof PostgresStore)) throw new Error("The restarted production store was memory.");
    const secondServer = await createServer({ store: restarted, origin: "http://localhost:3000" });
    const after = await secondServer.inject({ method: "GET", url: "/v1/projects/alpha" });
    expect(after.statusCode).toBe(200);
    expect(after.json().project.slug).toBe("alpha");
    await secondServer.close();
    await restarted.close();
    if (previousNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNodeEnv;
    if (previousDatabaseUrl === undefined) delete env.DATABASE_URL;
    else env.DATABASE_URL = previousDatabaseUrl;
    await second.close();
  }, 120_000);
});
