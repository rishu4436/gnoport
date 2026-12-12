// Loopback-only test APIs. No user keys, persisted data or real RPCs.
import { MemoryStore } from "@velport/database";
import { createServer } from "../apps/api/src/server.ts";
import { seedOnyxDemo } from "../apps/api/src/onyx-demo.ts";
const store = new MemoryStore();
const origin = "http://127.0.0.1:3918";
await seedOnyxDemo(store, origin);
const project = store.findProject("vpts-onyx");
const widget = store.listProjectWidgets(project.id)[0];
store.saveWidget({ ...widget, origins: [origin, "http://127.0.0.1:3919"] });
const session = store.openSession({address:project.ownerAddress, chainId:"onyx-1",expiresAt:Date.now()+600000});
const app = await createServer({
  store, origin, ready: async () => ({rpcUrl:"https://rpc.onyx.testnets.gno.land"}),
  quoteSwap: async (request) => {
    await new Promise(resolve => setTimeout(resolve, 320));
    return {executable:true,expectedOutput:"98105",minimumOutput:"97614",estimatedFees:[{label:"router fee",amount:"35"}],expiresAt:new Date(Date.now()+60000).toISOString(), inputAmount:request.amountIn};
  }
});
await app.listen({port:3920,host:"127.0.0.1"});
console.log(JSON.stringify({widget:widget.id,session:session.id}));
