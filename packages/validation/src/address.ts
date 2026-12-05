const GNO_ADDRESS = /^g1[a-z0-9]{38}$/;
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isGnoAddress(value: string): boolean {
  return GNO_ADDRESS.test(value);
}

export function isSolanaAddress(value: string): boolean {
  return SOLANA_ADDRESS.test(value);
}

export function assertGnoAddress(value: string): void {
  if (!isGnoAddress(value)) {
    throw new Error("Enter a gno.land address beginning with g1.");
  }
}

export function assertRecipient(family: "gno" | "solana", value: string): void {
  if (family === "gno") {
    assertGnoAddress(value);
    return;
  }
  if (!isSolanaAddress(value)) {
    throw new Error("Enter a Solana address in base58.");
  }
}

export function isPackagePath(value: string): boolean {
  return /^gno\.land\/(p|r)\/[a-z0-9][a-z0-9_/.-]{0,240}$/.test(value) && value.length <= 256;
}

export function addressNamespace(address: string, kind: "r" | "p", name: string): string {
  assertGnoAddress(address);
  if (!/^[a-z][a-z0-9_]{0,40}$/.test(name)) {
    throw new Error("Package name must start with a letter and use lowercase letters, digits, or underscores.");
  }
  const path = `gno.land/${kind}/${address}/${name}`;
  if (path.length > 256) throw new Error("Package path exceeds 256 characters.");
  return path;
}
