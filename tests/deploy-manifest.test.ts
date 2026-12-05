import { describe, expect, it } from "vitest";
import { deployManifest, ONYX_DEPLOYER } from "../apps/api/src/onyx-deploy.js";

describe("Onyx deploy manifest", () => {
  it("binds every package to the funded account and omits tests", () => {
    const manifest = deployManifest();
    expect(manifest.creator).toBe(ONYX_DEPLOYER);
    expect(manifest.gnsSwap.amountIn).toBe("30000000");
    expect(manifest.gnsSwap.minimumOutput).toBe("120000000");
    expect(manifest.packages).toHaveLength(7);
    expect(manifest.pool.token0).toBe(`gno.land/r/${ONYX_DEPLOYER}/vpts.VPTS`);
    for (const item of manifest.packages) {
      expect(item.path).toContain(ONYX_DEPLOYER);
      expect(item.files.some((file) => file.name.endsWith("_test.gno"))).toBe(false);
      expect(item.files.some((file) => file.name === "gnomod.toml" && file.body.includes(ONYX_DEPLOYER))).toBe(true);
    }
    const token = manifest.packages.find((item) => item.name === "sampletoken");
    expect(token?.files.find((file) => file.name === "sampletoken.gno")?.body).toContain(ONYX_DEPLOYER);
  });
});