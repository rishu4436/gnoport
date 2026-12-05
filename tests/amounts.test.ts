import { describe, expect, it } from "vitest";
import {
  allocationAmount,
  applyBps,
  assertAllocationsSumTo10000,
  estimateStorageDeposit,
  formatBaseUnits,
  minimumReceived,
  parseDecimalToBaseUnits,
} from "@gnoport/validation";

describe("integer amounts", () => {
  it("converts decimals without floating point", () => {
    expect(parseDecimalToBaseUnits("1.5", 6)).toBe("1500000");
    expect(parseDecimalToBaseUnits("0.000001", 6)).toBe("1");
    expect(formatBaseUnits("1500000", 6)).toBe("1.5");
  });

  it("rejects excess precision", () => {
    expect(() => parseDecimalToBaseUnits("1.0000001", 6)).toThrow(/decimal/);
  });

  it("applies the 15 bps router fee the way the quote layer does", () => {
    const fee = applyBps("4288839", 15);
    expect(fee.fee).toBe("6433");
    expect(fee.net).toBe("4282406");
    expect(minimumReceived(fee.net, 50)).toBe("4260993");
  });

  it("requires allocations to sum to 100 percent", () => {
    expect(() => assertAllocationsSumTo10000([{ bps: 5000 }, { bps: 4000 }])).toThrow(/10000/);
    assertAllocationsSumTo10000([{ bps: 2500 }, { bps: 7500 }]);
    expect(allocationAmount("1000000", 2500)).toBe("250000");
  });

  it("prices storage at 100 ugnot per byte", () => {
    expect(estimateStorageDeposit(10)).toBe("1000");
  });
});
