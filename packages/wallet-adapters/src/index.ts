export interface AdenaMessage {
  readonly type: string;
  readonly value: Record<string, unknown>;
}

export interface PreparedTransaction {
  readonly messages: readonly AdenaMessage[];
  readonly memo: string;
  readonly networkInfo: { readonly chainId: string; readonly rpcUrl: string };
}

export interface WalletErrorView {
  readonly code: string;
  readonly detail: string;
}

export function explainAdenaFailure(type: string | undefined): WalletErrorView {
  switch (type) {
    case "NOT_CONNECTED":
      return { code: "NOT_CONNECTED", detail: "Connect Adena before requesting a signature." };
    case "SIGN_REJECTED":
    case "TRANSACTION_REJECTED":
      return { code: "REJECTED", detail: "The wallet request was rejected. Nothing was broadcast." };
    case "UNSUPPORTED_TYPE":
      return { code: "UNSUPPORTED", detail: "This Adena account cannot complete that request. Session accounts cannot sign the ownership proof." };
    case "ACCOUNT_MISMATCH":
      return { code: "ACCOUNT_MISMATCH", detail: "The requested signer is not the connected account." };
    case "NO_PROVIDER":
      return { code: "NO_PROVIDER", detail: "Adena was not detected. Install the extension and reload this page." };
    default:
      return { code: type || "UNKNOWN", detail: "The wallet did not return a usable result." };
  }
}

export function assertNoKeyMaterial(value: string): void {
  const lowered = value.toLowerCase();
  if (lowered.includes("mnemonic") || lowered.includes("seed phrase") || lowered.includes("private key")) {
    throw new Error("VELPORT does not accept seed phrases or private keys.");
  }
}

export function signInMessage(input: { domain: string; chainId: string; nonce: string; expiresAt: string }): string {
  if (Buffer.byteLength(input.nonce, "utf8") < 16) throw new Error("Nonce is too short.");
  const message = [`VELPORT sign-in`, `Domain: ${input.domain}`, `Chain: ${input.chainId}`, `Nonce: ${input.nonce}`, `Expires: ${input.expiresAt}`].join("\n");
  if (Buffer.byteLength(message, "utf8") > 4096) throw new Error("Sign-in message exceeds Adena's 4096 byte limit.");
  return message;
}

/**
 * Adena injects window.adena in the top-level page. Cross-origin iframes must
 * not assume that injection works. Widgets open the VELPORT signing origin.
 */
export const ADENA_FRAME_POLICY = "popup-or-top-level";
