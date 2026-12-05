import { encodeSecp256k1Pubkey, pubkeyToAddress } from "@cosmjs/amino";
import { Secp256k1, Secp256k1Signature, sha256 } from "@cosmjs/crypto";
import { fromBase64, fromBech32, toBase64, toUtf8 } from "@cosmjs/encoding";

const MESSAGE_TYPE = "sign/MsgSignData";
const PUBKEY_TYPE = "/tm.PubKeySecp256k1";
const HALF_ORDER = BigInt("0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0");

export interface ArbitraryProof {
  signed?: unknown;
  signature?: {
    pubKey?: { typeUrl?: string; value?: string };
    signature?: string;
  };
}

function sortedJson(value: unknown): string {
  return JSON.stringify(sortValue(value)).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (!value || typeof value !== "object") return value;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries.map(([key, item]) => [key, sortValue(item)]));
}

function canonicalDoc(chainId: string, signer: string, data: string) {
  return {
    chain_id: chainId,
    account_number: "0",
    sequence: "0",
    fee: { amount: [], gas: "0" },
    msgs: [{ type: MESSAGE_TYPE, value: { signer, data: toBase64(toUtf8(data)) } }],
    memo: "",
  };
}

function readContent(doc: unknown): { chainId: string; signer: string; data: string } | null {
  if (!doc || typeof doc !== "object") return null;
  const record = doc as Record<string, unknown>;
  if (typeof record.chain_id !== "string" || !Array.isArray(record.msgs) || record.msgs.length !== 1) return null;
  const message = record.msgs[0] as Record<string, unknown>;
  if (!message || message.type !== MESSAGE_TYPE || !message.value || typeof message.value !== "object") return null;
  const value = message.value as Record<string, unknown>;
  if (typeof value.signer !== "string" || typeof value.data !== "string") return null;
  try {
    return { chainId: record.chain_id, signer: value.signer, data: new TextDecoder("utf-8", { fatal: true }).decode(fromBase64(value.data)) };
  } catch {
    return null;
  }
}

function lowS(signature: Uint8Array): boolean {
  const hex = [...signature.slice(32)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return BigInt(`0x${hex}`) <= HALF_ORDER;
}

/** Verifies an Adena SignArbitrary proof. Malformed input returns false. */
export async function verifyAdenaProof(proof: ArbitraryProof, expected: { signer: string; chainId: string; data: string }): Promise<boolean> {
  try {
    const content = readContent(proof.signed);
    if (!content) return false;
    if (content.signer !== expected.signer || content.chainId !== expected.chainId || content.data !== expected.data) return false;
    const pubKey = proof.signature?.pubKey;
    const signatureText = proof.signature?.signature;
    if (!pubKey || pubKey.typeUrl !== PUBKEY_TYPE || !pubKey.value || !signatureText) return false;
    const publicKey = Secp256k1.compressPubkey(fromBase64(pubKey.value));
    const prefix = fromBech32(content.signer).prefix;
    if (pubkeyToAddress(encodeSecp256k1Pubkey(publicKey), prefix) !== content.signer) return false;
    const signature = fromBase64(signatureText);
    if (signature.length !== 64 || !lowS(signature)) return false;
    const signBytes = new TextEncoder().encode(sortedJson(canonicalDoc(content.chainId, content.signer, content.data)));
    const supplied = new TextEncoder().encode(sortedJson(proof.signed));
    if (signBytes.length !== supplied.length || signBytes.some((byte, index) => byte !== supplied[index])) return false;
    return Secp256k1.verifySignature(Secp256k1Signature.fromFixedLength(signature), sha256(signBytes), publicKey);
  } catch {
    return false;
  }
}
