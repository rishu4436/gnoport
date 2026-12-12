// Public, read-only RPC checks. No secrets, signing functions or broadcast calls.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const address = "g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54";
const directory = process.argv[2] || "registry";
if (!["registry", "vpts", "campaign", "receipts", "sampletoken", "distribution", "vesting"].includes(directory)) throw new Error("Choose a directory under contracts/gno.");
const file = name => readFile(new URL("../contracts/gno/" + directory + "/" + name, import.meta.url), "utf8");
const path = (await file("gnomod.toml")).match(/^module\s*=\s*"([^"]+)"/m)?.[1];
if (!path || !["r", "p"].some(kind => path.startsWith("gno.land/" + kind + "/" + address + "/"))) throw new Error("Check the original deployer and namespace.");
const { readdir } = await import("node:fs/promises");
const files = (await readdir(new URL("../contracts/gno/" + directory + "/", import.meta.url)))
  .filter(name => name.endsWith(".gno") && !name.endsWith("_test.gno")).sort();
const sources = await Promise.all(files.map(file));
console.log("Original signer", address, "\nCandidate", path);
files.forEach((name,i) => console.log(name, "SHA-256", createHash("sha256").update(sources[i]).digest("hex")));
async function check(origin, network) {
  async function get(url) {
    const res = await fetch(origin + url, { signal: AbortSignal.timeout(12000), redirect: "error", cache: "no-store" });
    if (!res.ok) throw new Error("RPC HTTP " + res.status);
    const { result, error } = await res.json();
    if (error || !result) throw new Error("RPC did not return a result");
    return result;
  }
  const status = await get("/status");
  if (status.node_info?.network !== network) throw new Error("Unexpected chain");
  const sync = status.sync_info;
  const age = Date.now() - Date.parse(sync.latest_block_time);
  const fresh = sync.catching_up === false && sync.latest_block_height > 0 && age > -60000 && age < 120000;
  console.log(network, sync.latest_block_height, sync.latest_block_time, fresh ? "synced" : "syncing or stale");
  async function query(key, data) {
    const { response } = await get('/abci_query?path=%22' + key + '%22' + (data ? "&data=0x" + Buffer.from(data).toString("hex") : ""));
    const base = response?.ResponseBase;
    if (base?.Error) throw new Error(base.Error["@type"] || "RPC query failed");
    if (!base?.Data) throw new Error("Missing RPC data");
    return Buffer.from(base.Data, "base64").toString("utf8");
  }
  const account = JSON.parse(await query("auth/accounts/" + address));
  console.log(network, account ? "Account coins " + JSON.stringify(account.BaseAccount?.coins) : "No account returned. No GNOT visible.");
  const results = await Promise.allSettled(files.map(name => query("vm/qfile", path + "/" + name)));
  let same = true;
  results.forEach((entry,i) => {
    const equal = entry.status === "fulfilled" && entry.value === sources[i];
    if (!equal) same = false;
    console.log(network, files[i], equal ? "source matched" : entry.status === "rejected" ? "unverified · " + entry.reason.message : "different source");
  });
  if (!fresh || !same || !account) process.exitCode = 1;
  if (network === "gnoland-1" && fresh && same) {
    console.log("Verify the rendered page, transaction signer and BUIDL before editing DoraHacks.");
    console.log("Mainnet deployment link: https://" + path);
    console.log("Mainnet realm or package path: " + path);
  }
}
await Promise.all([["https://rpc.gno.land","gnoland-1"],["https://rpc.onyx.testnets.gno.land","onyx-1"]].map(async ([origin, network]) => {
  try { await check(origin, network); }
  catch (error) { console.error(network, "unverified ·", error.message); process.exitCode = 1; }
}));
