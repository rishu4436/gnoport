export interface SavedCall {
  readonly pkgPath: string;
  readonly func: string;
  readonly args: readonly string[];
  readonly send: string;
}

export interface SavedIntent {
  readonly caller: string;
  readonly calls: readonly SavedCall[];
}

export function txStrings(bytes: Uint8Array): string[] {
  const runs: string[] = [];
  let current = "";
  for (const byte of bytes) {
    if (byte >= 32 && byte <= 126) current += String.fromCharCode(byte);
    else if (current.length > 0) {
      runs.push(current);
      current = "";
    }
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

function take(runs: readonly string[], cursor: number, value: string): number {
  if (!value) return cursor;
  const index = runs.findIndex((run, position) => position >= cursor && run === value);
  return index < 0 ? -1 : index + 1;
}

export function matchSavedIntent(expected: SavedIntent | null, bytes: Uint8Array | null): { matched: boolean; reason: string } {
  if (!expected || !expected.caller || expected.calls.length === 0) {
    return { matched: false, reason: "This intent has no saved calls. A successful hash alone is not confirmation." };
  }
  if (!bytes || bytes.length === 0) {
    return { matched: false, reason: "The chain did not return the transaction body." };
  }
  const runs = txStrings(bytes);
  let cursor = take(runs, 0, expected.caller);
  if (cursor < 0) return { matched: false, reason: "The transaction signer does not match the saved caller." };
  for (const call of expected.calls) {
    cursor = take(runs, cursor, call.send);
    if (cursor < 0) return { matched: false, reason: "A saved send amount is not in the transaction." };
    cursor = take(runs, cursor, call.pkgPath);
    if (cursor < 0) return { matched: false, reason: "A saved package is not in the transaction." };
    cursor = take(runs, cursor, call.func);
    if (cursor < 0) return { matched: false, reason: "A saved function is not in the transaction." };
    for (const arg of call.args) {
      cursor = take(runs, cursor, arg);
      if (cursor < 0) return { matched: false, reason: "A saved argument is not in the transaction." };
    }
  }
  return { matched: true, reason: "The transaction matches the saved caller, calls, arguments, and amounts." };
}
