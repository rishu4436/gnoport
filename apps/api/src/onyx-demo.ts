import { WUGNOT } from "@velport/config";
import type { ProductStore } from "@velport/database";
import { ONYX_DEPLOYER, VPTS_TOKEN } from "./onyx-deploy.js";

const HARBOR_ID = "wgt_harbor_onyx_v1";

export async function seedOnyxDemo(store: ProductStore, origin: string): Promise<void> {
  const slug = "vpts-onyx";
  const project = (await store.findProject(slug)) ?? (await store.createProject({
    slug, name: "VPTS", description: "VELPORT’s demonstration token on Onyx, with a live GnoSwap pool.",
    category: "Testnet demo", website: "", ownerAddress: ONYX_DEPLOYER,
    chainId: "onyx-1", visibility: "public", verification: "registered",
  }));
  if (project.chainId !== "onyx-1" || project.ownerAddress !== ONYX_DEPLOYER) return;

  const widgets = await store.listProjectWidgets(project.id);
  const checkout = {
    projectId: project.id, backgroundColor: "#191824", textColor: "#f7f5fc",
    theme: "dark" as const, radius: 12, inputToken: WUGNOT.tokenKey, outputToken: VPTS_TOKEN,
    slippageBps: 50, mode: "swap", fee: 3000, wrapNative: true,
  };
  const host = new URL(origin).origin;
  const previous = widgets.find(widget => widget.id !== HARBOR_ID &&
    widget.inputToken === checkout.inputToken && widget.outputToken === checkout.outputToken);
  if (!previous) {
    await store.saveWidget({ ...checkout, name: "VPTS on Onyx", primaryColor: "#bda8ff", origins: [host] });
  }

  // A separate demo placement keeps the original allowlist, quote versions and analytics intact.
  // Never reset the owner's changes (including paused state or a revoked domain) on boot.
  if (host === "https://velport-production.up.railway.app" && !previous?.paused && !(await store.getWidget(HARBOR_ID))) {
    await store.saveWidget({
      ...checkout, id: HARBOR_ID, name: "Harbor Sailing Club", primaryColor: "#ff936f",
      origins: ["https://harbor-sailing-production.up.railway.app"], launcher: "pill", placement: "right",
    });
  }
}
