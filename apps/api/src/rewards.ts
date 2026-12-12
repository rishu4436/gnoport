import type { Member, RewardReceipt } from "@velport/database";

// The pilot replays the immutable settlement journal in insertion order.
// A promotion affects subsequent swaps only. Never compound invite bonuses.
const rules = {
  base: 100,
  daily: 5,
  inviter: 15,
  friend: 5,
  referralCap: 20,
  tiers: [
    { name: "Bronze", start: 0, boost: 0 },
    { name: "Silver", start: 500, boost: 2 },
    { name: "Gold", start: 1500, boost: 4 },
    { name: "Platinum", start: 3000, boost: 6 },
    { name: "Diamond", start: 5000, boost: 8 },
  ],
};

function tier(points: number) {
  return rules.tiers.reduce((index, level, i) => (points >= level.start ? i : index), 0);
}

export function rewardBoard(
  { members, receipts }: { members: Member[]; receipts: RewardReceipt[] },
  viewer?: string,
  today = new Date().toISOString().slice(0, 10),
) {
  const accounts = new Map(
    members.map((m) => [
      m.address,
      {
        ...m,
        points: 0,
        swaps: 0,
        invited: 0,
        active: 0,
        referralPoints: 0,
        daily: new Map<string, number>(),
        bonuses: new Map<string, number>(),
      },
    ]),
  );
  for (const { inviter } of members) {
    const parent = inviter && accounts.get(inviter);
    if (parent) parent.invited++;
  }

  const history: { at: string; points: number; reason: string; hash?: string }[] = [];
  for (const { address, hash, at } of receipts) {
    const buyer = accounts.get(address);
    if (!buyer) continue;
    const date = at.slice(0, 10);
    const count = buyer.daily.get(date) ?? 0;
    if (count >= rules.daily) continue;
    buyer.daily.set(date, count + 1);
    const level = rules.tiers[tier(buyer.points)]!;
    const earned = rules.base + level.boost + (buyer.inviter ? rules.friend : 0);
    buyer.points += earned;
    buyer.swaps++;
    if (viewer === address) history.push({ at, points: earned, reason: level.name + " swap", hash });
    const inviter = buyer.inviter && accounts.get(buyer.inviter);
    if (!inviter) continue;
    if (buyer.swaps === 1) inviter.active++;
    const referrals = inviter.bonuses.get(date) ?? 0;
    if (referrals >= rules.referralCap) continue;
    inviter.bonuses.set(date, referrals + 1);
    inviter.points += rules.inviter;
    inviter.referralPoints += rules.inviter;
    if (viewer === inviter.address) history.push({ at, points: rules.inviter, reason: "Referral" });
  }

  const ranked = [...accounts.values()]
    .filter((a) => a.points > 0)
    .sort((a, b) => b.points - a.points || a.address.localeCompare(b.address));
  let rank = 0,
    myRank: number | null = null;
  const leaderboard = ranked
    .map(({ address, points }, index) => {
      if (points !== ranked[index - 1]?.points) rank = index + 1;
      if (viewer === address) myRank = rank;
      return {
        rank,
        points,
        tier: tier(points),
        wallet: address.slice(0, 7) + "…" + address.slice(-5),
        you: viewer === address,
      };
    })
    .slice(0, 100);
  const me = viewer && accounts.get(viewer);
  return {
    rules,
    leaderboard,
    participants: ranked.length,
    address: viewer ?? null,
    me: me
      ? {
          points: me.points,
          rank: myRank,
          tier: tier(me.points),
          swaps: me.swaps,
          today: me.daily.get(today) ?? 0,
          code: me.code,
          referred: Boolean(me.inviter),
          invited: me.invited,
          active: me.active,
          referralPoints: me.referralPoints,
          history: history.slice(-50).reverse(),
        }
      : null,
  };
}
