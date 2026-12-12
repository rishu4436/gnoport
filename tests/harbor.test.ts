import { expect, it } from "vitest";
import { MemoryStore } from "@velport/database";
import { seedOnyxDemo } from "../apps/api/src/onyx-demo.js";

it("keeps Harbor separate from the original checkout and respects changes on restart", async () => {
  const store = new MemoryStore();
  const site = "https://velport-production.up.railway.app";
  await seedOnyxDemo(store, "http://localhost:3000");
  const project = store.findProject("vpts-onyx")!;
  const [original] = store.listProjectWidgets(project.id);
  expect(store.getWidget("wgt_harbor_onyx_v1")).toBeNull();
  await seedOnyxDemo(store, site);
  const harbor = store.getWidget("wgt_harbor_onyx_v1")!;
  expect(harbor.origins).toEqual(["https://harbor-sailing-production.up.railway.app"]);
  expect(harbor.outputToken).toBe(original!.outputToken);
  const paused = store.saveWidget({ ...harbor, paused: true, origins: [] });
  await seedOnyxDemo(store, site);
  expect(store.listProjectWidgets(project.id)).toEqual([original, paused]);
});
