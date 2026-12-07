export interface SavedCall {
  readonly pkgPath: string;
  readonly func: string;
  readonly args: readonly string[];
  readonly send: string;
}

export interface SavedIntent {
  readonly caller: string;
  readonly calls: readonly SavedCall[];
  readonly memo?: string;
}

export function txStrings(bytes: Uint8Array): string[] {
  return new TextDecoder("latin1").decode(bytes).match(/[ -~]+/g) ?? [];
}

// Gno Amino encodes StdTx messages as field 1 and MsgCall values in an Any envelope.
function bytesFields(bytes: Uint8Array): Map<number, Uint8Array[]> {
  let cursor = 0;
  const fields = new Map<number, Uint8Array[]>();
  function readVarint(): bigint {
    let value = 0n;
    for (let shift = 0n; shift < 70n && cursor < bytes.length; shift += 7n) {
      const byte = bytes[cursor++]!;
      value |= BigInt(byte & 127) << shift;
      if (byte < 128) return value;
    }
    throw new Error("Invalid Amino varint.");
  }
  while (cursor < bytes.length) {
    const key = Number(readVarint());
    const field = key >>> 3;
    if (field === 0 || key > 0xffffffff) throw new Error("Invalid Amino field.");
    switch (key & 7) {
      case 0:
        readVarint();
        break;
      case 2: {
        const length = Number(readVarint());
        if (length > bytes.length - cursor) throw new Error("Truncated Amino field.");
        const values = fields.get(field) ?? [];
        values.push(bytes.subarray(cursor, cursor + length));
        fields.set(field, values);
        cursor += length;
        break;
      }
      default:
        throw new Error("Unsupported Amino field.");
    }
  }
  return fields;
}

const utf8 = new TextDecoder("utf-8", { fatal: true });

function textField(fields: Map<number, Uint8Array[]>, key: number): string {
  const values = fields.get(key) ?? [];
  if (values.length > 1) throw new Error("Repeated Amino scalar.");
  return values[0] ? utf8.decode(values[0]) : "";
}

export function matchSavedIntent(expected: SavedIntent | null, bytes: Uint8Array | null): { matched: boolean; reason: string } {
  if (!expected?.caller || !expected.calls.length) return { matched: false, reason: "The intent has no saved calls." };
  if (!bytes?.length) return { matched: false, reason: "The chain did not return the transaction body." };

  try {
    const transaction = bytesFields(bytes);
    const messages = transaction.get(1) ?? [];
    if (expected.memo !== undefined && textField(transaction, 4) !== expected.memo) {
      return { matched: false, reason: "The transaction memo does not identify this intent." };
    }
    if (messages.length !== expected.calls.length) return { matched: false, reason: "The number of calls differs from the saved intent." };
    for (const [index, message] of messages.entries()) {
      const envelope = bytesFields(message);
      const values = envelope.get(2);
      if (textField(envelope, 1) !== "/vm.m_call" || values?.length !== 1) {
        return { matched: false, reason: "The transaction contains a different message type." };
      }
      const call = bytesFields(values[0]!);
      const args = (call.get(6) ?? []).map((value) => utf8.decode(value));
      const saved = expected.calls[index]!;
      if (textField(call, 1) !== expected.caller || textField(call, 2) !== saved.send
        || textField(call, 4) !== saved.pkgPath || textField(call, 5) !== saved.func
        || args.length !== saved.args.length || args.some((arg, position) => arg !== saved.args[position])) {
        return { matched: false, reason: "A caller, call argument, or attached amount differs from the saved intent." };
      }
    }
    return { matched: true, reason: "The chain transaction matches the saved intent." };
  } catch {
    return { matched: false, reason: "The chain transaction could not be decoded as Gno Amino." };
  }
}
