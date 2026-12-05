import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { afterAll, describe, expect, it } from "vitest";
import { PostgresStore } from "@velport/database";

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
    await second.close();
  }, 120_000);
});
