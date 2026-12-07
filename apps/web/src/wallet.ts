import { post } from "./client";

export interface WalletResult {
  status?: string;
  type?: string;
  message?: string;
  data?: { address?: string; hash?: string };
}

interface Adena {
  AddEstablish: (name: string) => Promise<WalletResult>;
  GetAccount: () => Promise<WalletResult>;
  SignArbitrary: (message: { data: string; signer: string }) => Promise<unknown>;
  DoContract: (transaction: object) => Promise<WalletResult>;
}

export function adenaWallet(): Adena {
  const adena = (window as Window & { adena?: Adena }).adena;
  if (!adena) throw new Error("Adena was not detected. Install the extension and switch to Onyx.");
  return adena;
}

export async function walletAccount(connect = false): Promise<string> {
  const adena = adenaWallet();
  let account = await adena.GetAccount().catch(() => null);
  if (!account?.data?.address && connect) {
    await adena.AddEstablish("VELPORT");
    account = await adena.GetAccount();
  }
  const address = account?.data?.address;
  if (!address) throw new Error(account?.message || "Approve the connection in Adena and try again.");
  return address;
}

export function chainHash(value: string): string {
  const trimmed = value.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return trimmed.toLowerCase();
  try {
    const bytes = Uint8Array.from(atob(trimmed), (char) => char.charCodeAt(0));
    return bytes.length === 32 ? [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("") : "";
  } catch {
    return "";
  }
}

export async function broadcast(transaction: object): Promise<string> {
  const response = await adenaWallet().DoContract(transaction);
  const hash = chainHash(response.data?.hash ?? "");
  if (!hash) throw new Error(response.message || response.type || "Adena did not return a chain hash.");
  return hash;
}

export async function signInWithAdena(): Promise<{ address: string; chainId: string }> {
  const address = await walletAccount(true);
  const chainId = "onyx-1";
  const { message } = await post<{ message: string }>("/v1/auth/challenge", { address, chainId });
  const result = await adenaWallet().SignArbitrary({ data: message, signer: address }) as { signed?: unknown; signature?: unknown; data?: unknown; message?: string };
  const proof = result?.signed && result.signature ? result : result?.data;
  if (!proof || typeof proof !== "object" || !("signed" in proof) || !("signature" in proof)) {
    throw new Error(result?.message || "Adena did not return a wallet ownership proof.");
  }
  return post("/v1/auth/verify", { address, chainId, message, proof });
}
