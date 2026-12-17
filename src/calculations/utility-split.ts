import type {
  UtilityBill,
  UtilitySplitParticipant,
  UtilitySplitRule,
} from '@/types/utilities';

/**
 * Pure math for the multi-participant utility ("rezsi") split.
 *
 * A participant list is household members with integer percents that
 * always sum to exactly 100. Moving one participant's slider
 * redistributes the difference over the other unlocked participants
 * proportionally, so the total can never leave 100 and saving is
 * never blocked by the sum. Locked participants never move; when
 * every other participant is locked, the moved slider is capped.
 *
 * Settlement mirrors the backend rules: a bill's own
 * `splitParticipants` win; a legacy shared bill gives the legacy
 * partner their snapshotted `partnerSharePercent` and spreads the
 * household-side remainder over the default participants (excluding
 * the partner) in proportion to their default percents; a private
 * bill falls on its owner (`privateOwnerUserId`, else the legacy
 * side). Only paid bills enter the balances; unpaid shares are
 * reported separately and are not yet a debt.
 */

export type SplitParticipant = UtilitySplitParticipant;

export interface SplitMember {
  id: number;
  name: string;
  role?: string;
}

export interface BillShare {
  userId: number;
  name: string;
  percent: number;
  amount: number;
}

export interface SettlementBreakdownBill {
  billId: number;
  name: string;
  total: number;
  paidByUserId: number | null;
  paidByName: string | null;
  splitRule: UtilitySplitRule;
  shares: BillShare[];
}

export interface ParticipantBalance {
  userId: number;
  name: string;
  /** Sum of the shares falling on this participant (paid bills). */
  shareTotal: number;
  /** Sum this participant actually paid out. */
  paidTotal: number;
  /** paidTotal - shareTotal. Negative = still owes, positive = is owed. */
  balance: number;
}

export interface SettlementTransfer {
  fromUserId: number;
  fromName: string;
  toUserId: number;
  toName: string;
  amount: number;
}

export interface MultiSettlement {
  participantBalances: ParticipantBalance[];
  transfers: SettlementTransfer[];
  /** Paid bills, item by item, behind every subtotal. */
  breakdown: SettlementBreakdownBill[];
  /** Per-participant share of the not-yet-paid bills (not a debt yet). */
  unpaidShares: Array<{ userId: number; name: string; amount: number }>;
  unpaidBreakdown: SettlementBreakdownBill[];
}

export interface SplitContext {
  /** Household default participants, or null when not configured. */
  defaultParticipants: SplitParticipant[] | null;
  /** Legacy single split partner, when configured. */
  partnerId: number | null;
  members: SplitMember[];
  /** Display name for a legacy household-side payment without a person. */
  householdSideName?: string;
}

const clampPercent = (value: number): number =>
  Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;

/**
 * Round non-negative values to integers summing to exactly `total`
 * (largest remainder; ties go to the larger value, then earlier
 * position, so the result is stable).
 */
export function largestRemainderRound(values: number[], total: number): number[] {
  const floors = values.map((v) => Math.max(0, Math.floor(v)));
  let remainder = Math.round(total) - floors.reduce((s, v) => s + v, 0);
  const order = values
    .map((v, i) => ({ i, frac: v - Math.floor(v), value: v }))
    .sort((a, b) => b.frac - a.frac || b.value - a.value || a.i - b.i);
  const result = [...floors];
  let cursor = 0;
  while (remainder > 0 && order.length > 0) {
    result[order[cursor % order.length].i] += 1;
    remainder -= 1;
    cursor += 1;
  }
  // Floors overshot (inputs summed above the total): take back from
  // the smallest fractional parts first, never below zero.
  const reverse = [...order].reverse();
  cursor = 0;
  while (remainder < 0 && reverse.length > 0) {
    const idx = reverse[cursor % reverse.length].i;
    if (result[idx] > 0) {
      result[idx] -= 1;
      remainder += 1;
    }
    cursor += 1;
    if (cursor > reverse.length * 200) break;
  }
  return result;
}

/** Scale raw weights to integer percents summing to exactly 100. */
function weightsToPercents(weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (weights.length === 0) return [];
  if (sum <= 0) {
    return largestRemainderRound(
      weights.map(() => 100 / weights.length),
      100,
    );
  }
  return largestRemainderRound(
    weights.map((w) => (Math.max(0, w) / sum) * 100),
    100,
  );
}

/**
 * Parse a participant list from settings/API data. Accepts both
 * `userId` and `user_id`. Returns null when there is nothing usable;
 * a usable list is rescaled to integer percents summing to 100.
 */
export function normalizeSplitParticipants(value: unknown): SplitParticipant[] | null {
  if (!Array.isArray(value)) return null;
  const byId = new Map<number, number>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const userId = Number(row.userId ?? row.user_id);
    if (!Number.isFinite(userId) || userId <= 0) continue;
    byId.set(userId, clampPercent(Number(row.percent)));
  }
  if (byId.size === 0) return null;
  const ids = [...byId.keys()];
  const percents = weightsToPercents(ids.map((id) => byId.get(id) ?? 0));
  return ids.map((userId, i) => ({ userId, percent: percents[i] }));
}

/** Equal integer percents for the given members, summing to 100. */
export function equalSplit(userIds: number[]): SplitParticipant[] {
  const percents = weightsToPercents(userIds.map(() => 1));
  return userIds.map((userId, i) => ({ userId, percent: percents[i] ?? 0 }));
}

/**
 * Move one participant to `newPercent`, redistributing the
 * difference over the other unlocked participants in proportion to
 * their current percents (equally when they are all at zero). Locked
 * participants never move, so the moved value is capped at
 * `100 - lockedSum`. A locked participant cannot be moved at all.
 * The result always sums to exactly 100.
 */
export function redistributePercents(
  participants: SplitParticipant[],
  changedId: number,
  newPercent: number,
  lockedIds: Iterable<number> = [],
): SplitParticipant[] {
  const locked = new Set([...lockedIds].map(Number));
  if (locked.has(Number(changedId))) return participants.map((p) => ({ ...p }));
  const changed = participants.find((p) => p.userId === Number(changedId));
  if (!changed) return participants.map((p) => ({ ...p }));

  const lockedSum = participants
    .filter((p) => p.userId !== changed.userId && locked.has(p.userId))
    .reduce((s, p) => s + p.percent, 0);
  const others = participants.filter(
    (p) => p.userId !== changed.userId && !locked.has(p.userId),
  );
  // With nobody unlocked to absorb the difference, the moved slider
  // cannot move at all: it stays at 100 - lockedSum.
  const target =
    others.length === 0
      ? 100 - lockedSum
      : Math.min(clampPercent(newPercent), 100 - lockedSum);
  const pool = 100 - target - lockedSum;
  const otherPercents =
    others.length === 0
      ? []
      : largestRemainderRound(
          (() => {
            const weightSum = others.reduce((s, p) => s + p.percent, 0);
            return others.map((p) =>
              weightSum > 0 ? (p.percent / weightSum) * pool : pool / others.length,
            );
          })(),
          pool,
        );
  const otherById = new Map(others.map((p, i) => [p.userId, otherPercents[i] ?? 0]));

  return participants.map((p) => {
    if (p.userId === changed.userId) return { ...p, percent: target };
    if (locked.has(p.userId)) return { ...p };
    return { ...p, percent: otherById.get(p.userId) ?? 0 };
  });
}

/**
 * Equal percents for everyone, except locked participants keep
 * theirs and the unlocked share the remainder equally.
 */
export function equalizePercents(
  participants: SplitParticipant[],
  lockedIds: Iterable<number> = [],
): SplitParticipant[] {
  const locked = new Set([...lockedIds].map(Number));
  const lockedSum = participants
    .filter((p) => locked.has(p.userId))
    .reduce((s, p) => s + p.percent, 0);
  const unlocked = participants.filter((p) => !locked.has(p.userId));
  if (unlocked.length === 0) return participants.map((p) => ({ ...p }));
  const pool = Math.max(0, 100 - lockedSum);
  const percents = largestRemainderRound(
    unlocked.map(() => pool / unlocked.length),
    pool,
  );
  const byId = new Map(unlocked.map((p, i) => [p.userId, percents[i] ?? 0]));
  return participants.map((p) =>
    locked.has(p.userId) ? { ...p } : { ...p, percent: byId.get(p.userId) ?? 0 },
  );
}

/**
 * Add a participant with an equal-ish share (100 / new count); the
 * share is taken from the existing participants proportionally.
 */
export function addParticipant(
  participants: SplitParticipant[],
  userId: number,
): SplitParticipant[] {
  if (participants.some((p) => p.userId === Number(userId))) {
    return participants.map((p) => ({ ...p }));
  }
  if (participants.length === 0) return [{ userId: Number(userId), percent: 100 }];
  const newPercent = Math.round(100 / (participants.length + 1));
  const scaled = largestRemainderRound(
    (() => {
      const sum = participants.reduce((s, p) => s + p.percent, 0);
      return participants.map((p) =>
        sum > 0 ? (p.percent / sum) * (100 - newPercent) : (100 - newPercent) / participants.length,
      );
    })(),
    100 - newPercent,
  );
  return [
    ...participants.map((p, i) => ({ ...p, percent: scaled[i] ?? 0 })),
    { userId: Number(userId), percent: newPercent },
  ];
}

/** Remove a participant; their percent spreads over the rest proportionally. */
export function removeParticipant(
  participants: SplitParticipant[],
  userId: number,
): SplitParticipant[] {
  const rest = participants.filter((p) => p.userId !== Number(userId));
  if (rest.length === 0) return [];
  if (rest.length === participants.length) return participants.map((p) => ({ ...p }));
  const percents = weightsToPercents(rest.map((p) => p.percent));
  return rest.map((p, i) => ({ ...p, percent: percents[i] ?? 0 }));
}

/** Same members with the same percents, regardless of order. */
export function participantsEqual(
  a: SplitParticipant[] | null | undefined,
  b: SplitParticipant[] | null | undefined,
): boolean {
  if (!a || !b) return !a && !b;
  if (a.length !== b.length) return false;
  const byId = new Map(b.map((p) => [p.userId, p.percent]));
  return a.every((p) => byId.get(p.userId) === p.percent);
}

/** "50/30/20" for a participant list, in list order. */
export function splitPercentsLabel(participants: SplitParticipant[]): string {
  return participants.map((p) => p.percent).join('/');
}

/**
 * The legacy single-partner fields derived from a participant list,
 * kept in sync on save for older readers: the partial participant
 * when there is one, else the previously configured partner when
 * still in the list, else the second participant.
 */
export function deriveLegacyPartner(
  participants: SplitParticipant[],
  members: Array<{ id: number; role?: string }>,
  currentPartnerId: number | null,
): { partnerId: number | null; partnerSharePercent: number } {
  if (participants.length === 0) {
    return { partnerId: currentPartnerId, partnerSharePercent: 50 };
  }
  const roleOf = (id: number) => members.find((m) => Number(m.id) === id)?.role;
  const partials = participants.filter((p) => roleOf(p.userId) === 'partial');
  const chosen =
    partials.find((p) => p.userId === currentPartnerId) ??
    partials[0] ??
    participants.find((p) => p.userId === currentPartnerId) ??
    participants[1] ??
    participants[0];
  return { partnerId: chosen.userId, partnerSharePercent: chosen.percent };
}

/**
 * The participant list a legacy partner + percent setting means:
 * the partner bears their percent, the household-side members share
 * the remainder equally. Null when no partner is configured.
 */
export function defaultParticipantsFromLegacy(input: {
  partnerId: number | null;
  partnerSharePercent: number;
  members: Array<{ id: number; role?: string }>;
}): SplitParticipant[] | null {
  const { partnerId, members } = input;
  if (partnerId == null) return null;
  const partnerPercent = clampPercent(input.partnerSharePercent);
  const householdSide = members.filter(
    (m) => Number(m.id) !== Number(partnerId) && m.role !== 'partial',
  );
  if (householdSide.length === 0) {
    return [{ userId: Number(partnerId), percent: 100 }];
  }
  const remainder = largestRemainderRound(
    householdSide.map(() => (100 - partnerPercent) / householdSide.length),
    100 - partnerPercent,
  );
  const byId = new Map<number, number>(
    householdSide.map((m, i) => [Number(m.id), remainder[i] ?? 0]),
  );
  byId.set(Number(partnerId), partnerPercent);
  return members
    .filter((m) => byId.has(Number(m.id)))
    .map((m) => ({ userId: Number(m.id), percent: byId.get(Number(m.id)) ?? 0 }));
}

function memberName(ctx: SplitContext, userId: number): string {
  return ctx.members.find((m) => Number(m.id) === userId)?.name || 'Családtag';
}

/** Household-side members: everyone who is not the partner or partial. */
function householdSideIds(ctx: SplitContext): number[] {
  return ctx.members
    .filter((m) => Number(m.id) !== ctx.partnerId && m.role !== 'partial')
    .map((m) => Number(m.id));
}

/**
 * The percent shares one bill falls into, by person. See the module
 * doc for the legacy rules. Percents sum to 100 whenever the bill
 * can be attributed at all.
 */
export function billSharePercents(
  bill: Pick<UtilityBill, 'splitRule' | 'partnerSharePercent'> & {
    splitParticipants?: SplitParticipant[] | null;
    privateOwnerUserId?: number | null;
  },
  ctx: SplitContext,
): SplitParticipant[] {
  if (bill.splitRule !== 'shared') {
    const owner =
      bill.privateOwnerUserId ??
      (bill.splitRule === 'partner-private' ? ctx.partnerId : null);
    if (owner != null) return [{ userId: Number(owner), percent: 100 }];
    // Legacy household-private without a recorded owner: the
    // household-side members bear it, equally.
    const side = householdSideIds(ctx);
    return equalSplit(side);
  }

  const own = normalizeSplitParticipants(bill.splitParticipants);
  if (own) return own;

  if (ctx.partnerId == null) {
    // No legacy partner: the household default is the whole rule.
    return ctx.defaultParticipants ? ctx.defaultParticipants.map((p) => ({ ...p })) : [];
  }

  // Legacy shared bill: the partner's snapshotted percent, and the
  // remainder over the default participants excluding the partner,
  // in proportion to their default percents (equally over the
  // household side when no default is configured).
  const partnerPercent = clampPercent(bill.partnerSharePercent ?? 50);
  const remainderPool = (ctx.defaultParticipants ?? []).filter(
    (p) => p.userId !== ctx.partnerId,
  );
  const remainder =
    remainderPool.length > 0
      ? largestRemainderRound(
          (() => {
            const weightSum = remainderPool.reduce((s, p) => s + p.percent, 0);
            return remainderPool.map((p) =>
              weightSum > 0
                ? (p.percent / weightSum) * (100 - partnerPercent)
                : (100 - partnerPercent) / remainderPool.length,
            );
          })(),
          100 - partnerPercent,
        )
      : null;
  const shares: SplitParticipant[] = [{ userId: ctx.partnerId, percent: partnerPercent }];
  if (remainder) {
    remainderPool.forEach((p, i) => shares.push({ userId: p.userId, percent: remainder[i] ?? 0 }));
  } else {
    const side = householdSideIds(ctx);
    const sidePercents = largestRemainderRound(
      side.map(() => (100 - partnerPercent) / Math.max(1, side.length)),
      100 - partnerPercent,
    );
    side.forEach((id, i) => shares.push({ userId: id, percent: sidePercents[i] ?? 0 }));
  }
  return shares;
}

/** One bill's shares with whole-Ft amounts summing to the bill total. */
export function billShares(
  bill: UtilityBill,
  ctx: SplitContext,
): BillShare[] {
  const percents = billSharePercents(bill, ctx);
  const amounts = largestRemainderRound(
    percents.map((p) => (bill.total * p.percent) / 100),
    Math.round(bill.total),
  );
  return percents.map((p, i) => ({
    userId: p.userId,
    name: memberName(ctx, p.userId),
    percent: p.percent,
    amount: amounts[i] ?? 0,
  }));
}

/**
 * Who a paid bill's money is credited to, by person and amount. A
 * recorded payer person wins; a legacy partner-side payment credits
 * the partner; a legacy household-side payment without a person is
 * credited over the household-side default participants in
 * proportion to their percents (equally without a default), so old
 * months still balance to zero instead of inventing a debt.
 */
function paidCredits(
  bill: UtilityBill,
  ctx: SplitContext,
): Array<{ userId: number; amount: number }> {
  if (bill.paidByUserId != null) {
    return [{ userId: Number(bill.paidByUserId), amount: bill.total }];
  }
  if (bill.paidBy === 'partner' && ctx.partnerId != null) {
    return [{ userId: ctx.partnerId, amount: bill.total }];
  }
  if (bill.paidBy === 'household' || bill.paidBy === 'partner') {
    const pool = (ctx.defaultParticipants ?? []).filter((p) => p.userId !== ctx.partnerId);
    if (pool.length > 0) {
      const weightSum = pool.reduce((s, p) => s + p.percent, 0);
      return pool.map((p) => ({
        userId: p.userId,
        amount:
          weightSum > 0 ? (bill.total * p.percent) / weightSum : bill.total / pool.length,
      }));
    }
    const side = householdSideIds(ctx);
    if (side.length > 0) {
      return side.map((id) => ({ userId: id, amount: bill.total / side.length }));
    }
  }
  return [];
}

function isPaid(bill: UtilityBill): boolean {
  return bill.paidByUserId != null || bill.paidBy != null;
}

function breakdownBill(bill: UtilityBill, ctx: SplitContext): SettlementBreakdownBill {
  const payerId = bill.paidByUserId != null ? Number(bill.paidByUserId) : null;
  return {
    billId: bill.id,
    name: bill.type,
    total: bill.total,
    paidByUserId: payerId,
    paidByName:
      payerId != null
        ? memberName(ctx, payerId)
        : bill.paidBy === 'partner' && ctx.partnerId != null
          ? memberName(ctx, ctx.partnerId)
          : bill.paidBy === 'household'
            ? (ctx.householdSideName ?? 'Háztartás')
            : null,
    splitRule: bill.splitRule,
    shares: billShares(bill, ctx),
  };
}

/** Greedy fewest transfers: biggest debtor pays biggest creditor first. */
export function greedyTransfers(
  balances: Array<{ userId: number; name: string; balance: number }>,
): SettlementTransfer[] {
  const debtors = balances
    .filter((b) => b.balance < 0)
    .map((b) => ({ ...b, remaining: -b.balance }))
    .sort((a, b) => b.remaining - a.remaining || a.userId - b.userId);
  const creditors = balances
    .filter((b) => b.balance > 0)
    .map((b) => ({ ...b, remaining: b.balance }))
    .sort((a, b) => b.remaining - a.remaining || a.userId - b.userId);
  const transfers: SettlementTransfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = Math.min(debtors[d].remaining, creditors[c].remaining);
    if (amount > 0) {
      transfers.push({
        fromUserId: debtors[d].userId,
        fromName: debtors[d].name,
        toUserId: creditors[c].userId,
        toName: creditors[c].name,
        amount,
      });
    }
    debtors[d].remaining -= amount;
    creditors[c].remaining -= amount;
    if (debtors[d].remaining === 0) d += 1;
    if (creditors[c].remaining === 0) c += 1;
  }
  return transfers;
}

/**
 * The month's multi-participant settlement from its bills: balances
 * and transfers from paid bills only, the item-by-item breakdown
 * behind them, and the unpaid bills' shares kept separate.
 */
export function computeMultiSettlement(
  bills: UtilityBill[],
  ctx: SplitContext,
): MultiSettlement {
  const shareTotals = new Map<number, number>();
  const paidTotals = new Map<number, number>();
  const unpaidTotals = new Map<number, number>();
  const breakdown: SettlementBreakdownBill[] = [];
  const unpaidBreakdown: SettlementBreakdownBill[] = [];

  for (const bill of bills) {
    const entry = breakdownBill(bill, ctx);
    if (!isPaid(bill)) {
      unpaidBreakdown.push(entry);
      for (const share of entry.shares) {
        unpaidTotals.set(share.userId, (unpaidTotals.get(share.userId) ?? 0) + share.amount);
      }
      continue;
    }
    breakdown.push(entry);
    for (const share of entry.shares) {
      shareTotals.set(share.userId, (shareTotals.get(share.userId) ?? 0) + share.amount);
    }
    for (const credit of paidCredits(bill, ctx)) {
      paidTotals.set(credit.userId, (paidTotals.get(credit.userId) ?? 0) + credit.amount);
    }
  }

  // Participant order: default list first, then anyone else who
  // appears, by name — stable between loads.
  const orderedIds: number[] = [];
  for (const p of ctx.defaultParticipants ?? []) {
    if (!orderedIds.includes(p.userId)) orderedIds.push(p.userId);
  }
  const extraIds = [...new Set([...shareTotals.keys(), ...paidTotals.keys()])]
    .filter((id) => !orderedIds.includes(id))
    .sort((a, b) => memberName(ctx, a).localeCompare(memberName(ctx, b), 'hu'));
  orderedIds.push(...extraIds);

  const participantBalances: ParticipantBalance[] = orderedIds
    .filter((id) => shareTotals.has(id) || paidTotals.has(id))
    .map((id) => {
      const shareTotal = Math.round(shareTotals.get(id) ?? 0);
      const paidTotal = Math.round(paidTotals.get(id) ?? 0);
      return {
        userId: id,
        name: memberName(ctx, id),
        shareTotal,
        paidTotal,
        balance: paidTotal - shareTotal,
      };
    });

  // Whole-Ft rounding can leave the balances a forint off zero;
  // absorb it on the largest balance so transfers settle exactly.
  const residual = participantBalances.reduce((s, b) => s + b.balance, 0);
  if (residual !== 0 && participantBalances.length > 0) {
    const largest = participantBalances.reduce((a, b) =>
      Math.abs(b.balance) > Math.abs(a.balance) ? b : a,
    );
    largest.balance -= residual;
  }

  const orderOf = (id: number) => {
    const idx = orderedIds.indexOf(id);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  };
  const unpaidShares = [...unpaidTotals.entries()]
    .map(([userId, amount]) => ({ userId, name: memberName(ctx, userId), amount }))
    .sort((a, b) => orderOf(a.userId) - orderOf(b.userId) || a.name.localeCompare(b.name, 'hu'));

  return {
    participantBalances,
    transfers: greedyTransfers(participantBalances),
    breakdown,
    unpaidShares,
    unpaidBreakdown,
  };
}
