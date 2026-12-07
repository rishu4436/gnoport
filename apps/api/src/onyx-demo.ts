import { WUGNOT } from "@velport/config";
import type { ProductStore } from "@velport/database";
import { ONYX_DEPLOYER, VPTS_TOKEN } from "./onyx-deploy.js";

export async function seedOnyxDemo(store: ProductStore, origin: string): Promise<void> {
  const slug = "vpts-onyx";
  const project = (await store.findProject(slug)) ?? (await store.createProject({
    slug, name: "VPTS", description: "VELPORT’s demonstration token on Onyx, with a live GnoSwap pool.",
    category: "Testnet demo", website: "", ownerAddress: ONYX_DEPLOYER,
    chainId: "onyx-1", visibility: "public", verification: "registered",
  }));
  if (project.chainId !== "onyx-1" || project.ownerAddress !== ONYX_DEPLOYER) return;

  const widgets = await store.listProjectWidgets(project.id);
  if (widgets.some((widget) => widget.inputToken === WUGNOT.tokenKey && widget.outputToken === VPTS_TOKEN)) return;
  await store.saveWidget({
    projectId: project.id, name: "VPTS on Onyx", primaryColor: "#bda8ff", backgroundColor: "#191824", textColor: "#f7f5fc",
    theme: "dark", radius: 12, inputToken: WUGNOT.tokenKey, outputToken: VPTS_TOKEN,
    slippageBps: 50, origins: [new URL(origin).origin], mode: "swap", fee: 3000, wrapNative: true,
  });
}
