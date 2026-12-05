"use client";

import { useEffect, useState } from "react";
import { api, apiBase } from "../../src/client";

const DEPLOYER = "g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54";

interface PackageFile { name: string; body: string }
interface DeployPackage { name: string; path: string; deposit: string; files: PackageFile[] }
interface Manifest {
  chainId: string;
  rpcUrl: string;
  creator: string;
  packages: DeployPackage[];
  gnsSwap: { inputToken: string; outputToken: string; amountIn: string; minimumOutput: string; route: string; reason: string };
  pool: { token0: string; token1: string; fee: number; sqrtPriceX96: string; creationFee: string; poolAddress: string; gnsPackage: string };
}

interface AdenaResult {
  status?: string;
  type?: string;
  message?: string;
  data?: { hash?: string; height?: string };
}

function networkInfo(manifest: Manifest) {
  return { chainId: manifest.chainId, rpcUrl: manifest.rpcUrl };
}

export default function DeployPage() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [balance, setBalance] = useState("");
  const [log, setLog] = useState("Checking the Onyx account before any signature.");
  const [done, setDone] = useState<string[]>([]);

  useEffect(() => {
    void (async () => {
      const [body, account] = await Promise.all([
        api<Manifest>("/v1/onyx/deploy"),
        api<{ coins: string; sequence: string }>(`/v1/onyx/account/${DEPLOYER}`),
      ]);
      setManifest(body);
      setBalance(`${account.coins} at sequence ${account.sequence}`);
      setLog("Balance is loaded from Onyx. Connect the funded Adena account, set the network to Onyx, then use the buttons in order.");
    })().catch((error: unknown) => setLog(error instanceof Error ? error.message : "The API is not reachable."));
  }, []);

  async function accountAddress(): Promise<string> {
    const adena = (window as unknown as { adena?: { AddEstablish: (name: string) => Promise<unknown>; GetAccount: () => Promise<{ data?: { address?: string } }> } }).adena;
    if (!adena) throw new Error("Adena is not installed in this browser.");
    await adena.AddEstablish("VELPORT");
    const account = await adena.GetAccount();
    const address = account.data?.address ?? "";
    if (address !== DEPLOYER) throw new Error(`Adena is ${address || "not connected"}. Switch to ${DEPLOYER}.`);
    return address;
  }

  async function send(messages: unknown[], memo: string) {
    if (!manifest) throw new Error("Manifest is not loaded.");
    const adena = (window as unknown as { adena?: { DoContract: (tx: unknown) => Promise<AdenaResult> } }).adena;
    if (!adena) throw new Error("Adena is not installed in this browser.");
    const result = await adena.DoContract({ messages, memo, networkInfo: networkInfo(manifest) });
    const hash = result.data?.hash ?? "";
    if (!hash) throw new Error(result.message || result.type || "Adena did not return a transaction hash.");
    return hash;
  }

  async function buyGns() {
    if (!manifest) return;
    try {
      const caller = await accountAddress();
      const deadline = String(Math.floor(Date.now() / 1000) + 10 * 60);
      const hash = await send([
        { type: "/vm.m_call", value: { caller, send: `${manifest.gnsSwap.amountIn}ugnot`, pkg_path: "gno.land/r/gnoland/wugnot", func: "Deposit", args: [] } },
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: "gno.land/r/gnoland/wugnot", func: "Approve", args: ["g1vc883gshu5z7ytk5cdynhc8c2dh67pdp4cszkp", manifest.gnsSwap.amountIn] } },
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: "gno.land/r/gnoswap/router", func: "ExactInSingleSwapRoute", args: [manifest.gnsSwap.inputToken, manifest.gnsSwap.outputToken, manifest.gnsSwap.amountIn, manifest.gnsSwap.route, manifest.gnsSwap.minimumOutput, "0", deadline, ""] } },
      ], "VELPORT acquire GNS");
      setLog(`GNS swap submitted.\nHash ${hash}\nMinimum received ${manifest.gnsSwap.minimumOutput} base units.\nWait for the wallet result, then deploy the packages.`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : "The GNS swap was not submitted.");
    }
  }

  async function deployRegistered() {
    if (!manifest) return;
    const item = manifest.packages.find((pkg) => pkg.name === "vpts");
    if (!item) throw new Error("The vpts package is not in the manifest.");
    await deployPackage(item);
  }

  async function mintMore() {
    try {
      const caller = await accountAddress();
      const hash = await send([
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: `gno.land/r/${DEPLOYER}/sampletoken`, func: "Mint", args: [caller, "499000"] } },
      ], "VELPORT mint VPTS");
      setLog(`Mint submitted.\nHash ${hash}\nThis raises the VPTS balance from 1000 to 500000 base units. The cap stays 1000000.`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : "The mint was not submitted.");
    }
  }

  async function createPool() {
    if (!manifest) return;
    try {
      const caller = await accountAddress();
      const hash = await send([
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: manifest.pool.gnsPackage, func: "Approve", args: [manifest.pool.poolAddress, manifest.pool.creationFee] } },
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: "gno.land/r/gnoswap/pool", func: "CreatePool", args: [manifest.pool.token0, manifest.pool.token1, String(manifest.pool.fee), manifest.pool.sqrtPriceX96] } },
      ], "VELPORT create VPTS pool");
      setLog(`Pool creation submitted.\nHash ${hash}\nIt approves 100000000 GNS base units and creates the 3000-fee pool at price 1.`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : "The pool was not submitted.");
    }
  }

  async function addLiquidity() {
    if (!manifest) return;
    try {
      const caller = await accountAddress();
      const deadline = String(Math.floor(Date.now() / 1000) + 10 * 60);
      const hash = await send([
        { type: "/vm.m_call", value: { caller, send: "400000ugnot", pkg_path: "gno.land/r/gnoland/wugnot", func: "Deposit", args: [] } },
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: `gno.land/r/${DEPLOYER}/vpts`, func: "Approve", args: [manifest.pool.poolAddress, "400000"] } },
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: "gno.land/r/gnoland/wugnot", func: "Approve", args: [manifest.pool.poolAddress, "400000"] } },
        { type: "/vm.m_call", value: { caller, send: "", pkg_path: "gno.land/r/gnoswap/position", func: "Mint", args: [manifest.pool.token0, manifest.pool.token1, "3000", "-600", "600", "400000", "400000", "360000", "360000", deadline, caller, ""] } },
      ], "VELPORT add VPTS liquidity");
      setLog(`Liquidity submitted.\nHash ${hash}\nIt wraps 0.4 GNOT, approves the pool realm ${manifest.pool.poolAddress}, and adds 400000 base units of each token.`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : "Liquidity was not submitted.");
    }
  }

  async function fundCustomer() {
    try {
      const caller = await accountAddress();
      const hash = await send([{
        type: "/bank.MsgSend",
        value: { from_address: caller, to_address: "g1e7539ukyrlqs955v7e4u7wg3tj6whkwarwvdex", amount: "2000000ugnot" },
      }], "VELPORT fund customer");
      setLog(`Customer funding submitted.\nHash ${hash}\n2 GNOT goes to g1e7539ukyrlqs955v7e4u7wg3tj6whkwarwvdex. About 245 GNOT stays in your wallet.`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : "The transfer was not submitted.");
    }
  }

  async function deployPackage(item: DeployPackage) {
    try {
      const creator = await accountAddress();
      const hash = await send([{
        type: "/vm.m_addpkg",
        value: { creator, deposit: item.deposit, package: { name: item.name, path: item.path, files: item.files } },
      }], `VELPORT addpkg ${item.name}`);
      setDone((current) => [...current, item.path]);
      setLog(`Submitted ${item.path}\nHash ${hash}\nRealm https://onyx.testnets.gno.land/${item.path.replace("gno.land/", "")}`);
    } catch (error) {
      setLog(error instanceof Error ? error.message : "The package was not submitted.");
    }
  }

  return (
    <div className="page">
      <p className="kicker">Onyx onyx-1</p>
      <h1>Deploy with Adena</h1>
      <p className="lede">Signer {DEPLOYER}. Chain balance {balance || "loading"}. Keep at least 100 GNOT unspent. This page does not ask for a seed phrase.</p>
      <div className="actions">
        <button className="btn" type="button" onClick={() => void buyGns()}>1. Buy GNS with 30 GNOT</button>
      </div>
      <p className="lede">The pool error means GnoSwap only accepts a token registered from its own realm. sampletoken.VPTS cannot be changed after deployment. Deploy the new vpts realm first. Its init registers the token. Then create the pool. Do not repeat the failed pool transaction before that.</p>
      <div className="actions">
        <button className="btn" type="button" onClick={() => void deployRegistered()}>2. Deploy registered VPTS</button>
        <button className="btn" type="button" onClick={() => void createPool()}>3. Create the vpts/wugnot pool</button>
        <button className="btn" type="button" onClick={() => void addLiquidity()}>4. Add 0.4 GNOT of liquidity</button>
        <button className="btn" type="button" onClick={() => void fundCustomer()}>5. Send 2 GNOT to the customer wallet</button>
      </div>
      {manifest?.packages.map((item) => (
        <div className="actions" key={item.path}>
          <button className="btn-ghost" type="button" disabled={done.includes(item.path)} onClick={() => void deployPackage(item)}>
            Deploy {item.name}
          </button>
          <span>{item.path}</span>
        </div>
      ))}
      <pre className="num" style={{ whiteSpace: "pre-wrap" }}>{log}</pre>
      <p className="lede">API {apiBase()}</p>
    </div>
  );
}
