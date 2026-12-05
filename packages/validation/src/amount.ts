export class AmountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AmountError";
  }
}

const BASE_UNITS = /^(0|[1-9][0-9]*)$/;
const DECIMAL = /^(0|[1-9][0-9]*)(\.[0-9]+)?$/;

export function parseBaseUnits(value: string): bigint {
  if (!BASE_UNITS.test(value)) {
    throw new AmountError("Token quantities must be non-negative integer strings.");
  }
  return BigInt(value);
}

export function parseDecimalToBaseUnits(input: string, decimals: number): string {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new AmountError("Decimals must be an integer from 0 through 18.");
  }
  const trimmed = input.trim();
  if (!DECIMAL.test(trimmed)) {
    throw new AmountError("Enter a decimal amount without commas or exponents.");
  }
  const [whole, fraction = ""] = trimmed.split(".");
  if (fraction.length > decimals) {
    throw new AmountError(`This token allows at most ${decimals} decimal places.`);
  }
  const digits = `${whole}${fraction.padEnd(decimals, "0")}`.replace(/^0+(?=\d)/, "");
  return digits === "" ? "0" : digits;
}

export function formatBaseUnits(amount: string, decimals: number): string {
  const value = parseBaseUnits(amount);
  if (decimals === 0) return value.toString();
  const raw = value.toString().padStart(decimals + 1, "0");
  const whole = raw.slice(0, raw.length - decimals);
  const fraction = raw.slice(raw.length - decimals).replace(/0+$/, "");
  return fraction.length > 0 ? `${whole}.${fraction}` : whole;
}

export function applyBps(amount: string, bps: number): { fee: string; net: string } {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw new AmountError("Basis points must be an integer from 0 through 10000.");
  }
  const value = parseBaseUnits(amount);
  const fee = (value * BigInt(bps)) / 10_000n;
  return { fee: fee.toString(), net: (value - fee).toString() };
}

export function minimumReceived(expectedOut: string, slippageBps: number): string {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1_000) {
    throw new AmountError("Slippage must be an integer from 0 through 1000 basis points.");
  }
  const value = parseBaseUnits(expectedOut);
  return ((value * BigInt(10_000 - slippageBps)) / 10_000n).toString();
}

export function sumAllocations(parts: readonly { bps: number }[]): number {
  return parts.reduce((total, part) => {
    if (!Number.isInteger(part.bps) || part.bps < 0) {
      throw new AmountError("Allocation basis points must be a non-negative integer.");
    }
    return total + part.bps;
  }, 0);
}

export function assertAllocationsSumTo10000(parts: readonly { bps: number }[]): void {
  const total = sumAllocations(parts);
  if (total !== 10_000) {
    throw new AmountError(`Allocations sum to ${total} basis points. They must sum to 10000.`);
  }
}

export function allocationAmount(supply: string, bps: number): string {
  return applyBps(supply, bps).fee;
}

export function estimateStorageDeposit(byteLength: number): string {
  if (!Number.isInteger(byteLength) || byteLength < 0) {
    throw new AmountError("Byte length must be a non-negative integer.");
  }
  return (BigInt(byteLength) * 100n).toString();
}
