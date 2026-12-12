import type { CampaignRow } from "@velport/database";

export function campaigns(rows: CampaignRow[]) {
  const groups = new Map<string, CampaignRow[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.widget, row.placement]);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const { widget, placement } = group[0]!;
    const count = (test: (row: CampaignRow) => unknown) => new Set(group.filter(test).map((row) => row.visit)).size;
    const paid = group.filter((row) => row.buyer);
    const volumes = new Map<string, { token: string; amount: string; decimals?: number }>();
    for (const row of paid) {
      if (!row.token || !row.amount) continue;
      const amount = BigInt(volumes.get(row.token)?.amount ?? 0) + BigInt(row.amount);
      volumes.set(row.token, { token: row.token, amount: amount.toString(), decimals: row.decimals });
    }
    return {
      widget,
      placement,
      lastLoad: group.reduce((last, row) => (row.opened && row.opened > last ? row.opened : last), ""),
      opened: count((row) => row.opened || row.quoted),
      quoted: count((row) => row.quoted),
      reviewed: count((row) => row.reviewed),
      submitted: count((row) => row.submitted),
      confirmed: count((row) => row.buyer),
      purchases: paid.length,
      buyers: new Set(paid.map((row) => row.buyer)).size,
      volumes: [...volumes.values()],
    };
  });
}
