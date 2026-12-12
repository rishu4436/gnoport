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
    expect((await second.listPublicProjects())[0]?.checkout).toEqual({id:widget.id,token:widget.outputToken});
    const another = await second.saveWidget({ ...widget, id: undefined, outputToken: "gno.land/r/another/token.OTHER" });
    const all = await second.listPublicProjects({ allCheckouts: true });
    expect(all.map(p => p.checkout?.token).sort()).toEqual([another.outputToken, widget.outputToken].sort());
    await second.saveWidget({ ...another, paused: true });
    expect((await second.listPublicProjects({ allCheckouts: true })).map(p => p.checkout?.id)).toEqual([widget.id]);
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
    const joins = await Promise.all([second.joinRewards(ownerA,"123456abcdef",""), second.joinRewards(ownerA,"123456abcdef","")]);
    expect(joins.sort()).toEqual(["created","joined"]);
    expect(await second.joinRewards(ownerB,"fedcba654321","123456abcdef")).toBe("created");
    const placement="embed:http://127.0.0.1:3010";
    await second.openCheckout({widget:widget.id,visit:"view1",placement});
    const quote = await second.saveBoundQuote({
      placement,visit:"view1",
      widgetId: widget.id, projectId: alpha.id, chainId: "onyx-1", inputToken: widget.inputToken,
      outputToken: widget.outputToken, fee: 3000, amountIn: "1", expectedOutput: "2", minimumOutput: "1",
      route: "test", slippageBps: 50, expiresAt: Date.now() + 60_000, parentOrigin: "http://127.0.0.1:3010", wrapNative: false,
    });
    const draft = {
      projectId: alpha.id, chainId: "onyx-1", hash: null, status: "awaiting_signature",
      kind: "widget_purchase", environment: "testnet", referral: null,
      expectation: { caller: ownerA, calls: [{ pkgPath: "gno.land/r/example/test", func: "Swap", args: ["1"], send: "" }] },
    } as const;
    const createIntent = { ...draft, expectation: { ...draft.expectation, calls: [{ ...draft.expectation.calls[0], args: ["1"] }] } };
    const [left, right] = await Promise.all([second.bindQuoteIntent(quote.id, createIntent), second.bindQuoteIntent(quote.id, createIntent)]);
    expect(left?.id).toBe(right?.id);
    const submitted = await second.submitIntent(left!.id, "ac".repeat(32));
    expect(submitted?.status).toBe("submitted");
    expect((await second.getBoundQuote(quote.id))?.consumed).toBe(true);
    const confirmed = { ...submitted!, status: "confirmed", counted: true } as const;
    const decisions = await Promise.all([second.settleIntent(confirmed, "{}"), second.settleIntent(confirmed, "{}")]);
    expect(decisions.filter(Boolean)).toHaveLength(1);
    expect(await second.projectAnalytics(alpha.id)).toMatchObject({ confirmedAttributed: 1 });
    expect((await second.purchaseHistory(ownerA))[0]).toMatchObject({hash:submitted!.hash,status:"confirmed"});
    expect((await second.campaignRows(alpha.id)).find(row=>row.quoted)).toMatchObject({buyer:ownerA,amount:"1",placement});
    await second.close();
    const third=await PostgresStore.connect(url);
    const journal=await third.rewardSnapshot();
    expect(journal.members.find(m=>m.address===ownerB)?.inviter).toBe(ownerA);
    expect(journal.receipts).toHaveLength(1);
    expect(journal.receipts[0]).toMatchObject({address:ownerA,hash:submitted!.hash});
    await third.close();
  }, 120_000);
});
