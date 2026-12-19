import type {
  UtilityBill,
  UtilityPrivateOwnerParticipant,
  UtilitySplitGroupParticipant,
  UtilitySplitParticipant,
  UtilitySplitParticipantSetting,
  UtilitySplitPersonParticipant,
  UtilitySplitRule,
} from '@/types/utilities';

/**
 * Pure math for the multi-participant utility ("rezsi") split.
 *
 * A participant is either one household member or a named group of
 * members who share one pot and take part as a single participant
 * (no settlement inside the group). A member belongs to at most one
 * participant; a partial-role member is always a standalone person.
 * Percents are integers summing to exactly 100. Moving one
 * participant's slider redistributes the difference over the other
 * unlocked participants proportionally, so the total can never leave
 * 100 and saving is never blocked by the sum. Locked participants
 * never move; when every other participant is locked, the moved
 * slider is capped.
 *
 * Settlement mirrors the backend rules: a bill's own
 * `splitParticipants` win, except that anyone who now belongs to a
 * configured group participant always settles as that group — a
 * stale person snapshot recorded before the group existed never
 * renders as a separate participant beside their group; a legacy shared bill gives the legacy
 * partner their snapshotted `partnerSharePercent` and spreads the
 * household-side remainder over the default participants (excluding
 * the partner's participant) in proportion to their default
 * percents; a private bill falls on its bearer — a group snapshot
 * (`privateOwnerParticipant`) bears it as one participant, a person
 * who belongs to a group participant is borne by that group, a
 * standalone owner bears it personally, else the legacy side. A
 * payment by a group member is credited to the group; the breakdown
 * still names the actual payer. Only paid bills enter the balances;
 * unpaid shares are reported separately and are not yet a debt.
 *
 * The configured default participant list (Settings → Modules →
 * Rezsi) is the single source of who takes part: nobody outside it
 * appears as a settlement participant just for paying a bill, for
 * owning a private cost, or for being a household member. A full
 * member outside the list who paid is credited to the
 * household-side participants (the breakdown still names the actual
 * payer), and their private cost is borne by the household-side
 * participants; only an explicit per-bill snapshot can bring
 * another participant into the balances. Legacy bills (person-only
 * lists, partner ratio, side rules) calculate exactly as before.
 */

export function isInternetUtilityBillName(text: string | null | undefined): boolean {
  return /internet|wi-?fi|szélessáv|szelessav/i.test(text ?? '');
}

export type SplitParticipant = UtilitySplitParticipant;
export type SplitPersonParticipant = UtilitySplitPersonParticipant;
export type SplitGroupParticipant = UtilitySplitGroupParticipant;

export interface SplitMember {
  id: number;
  name: string;
  role?: string;
}

/** Stable identity of a participant: `user:<id>` or `group:<id>`. */
export type ParticipantKey = string;

export function isGroupParticipant(
  participant: SplitParticipant,
): participant is SplitGroupParticipant {
  return 'memberUserIds' in participant;
}

export function participantKey(participant: SplitParticipant): ParticipantKey {
  return isGroupParticipant(participant)
    ? `group:${participant.id}`
    : `user:${participant.userId}`;
}

/** Legacy numeric ids and bare keys both resolve to a participant key. */
export function toParticipantKey(id: number | string): ParticipantKey {
  if (typeof id === 'number') return `user:${id}`;
  return id.includes(':') ? id : `user:${id}`;
}

export function participantMemberIds(participant: SplitParticipant): number[] {
  return isGroupParticipant(participant)
    ? [...participant.memberUserIds]
    : [participant.userId];
}

export function participantName(
  participant: SplitParticipant,
  members: SplitMember[],
): string {
  if (isGroupParticipant(participant)) return participant.name || 'Csoport';
  return members.find((m) => Number(m.id) === participant.userId)?.name || 'Családtag';
}

/** The participant a person belongs to (themselves or their group). */
export function participantForUser(
  participants: SplitParticipant[] | null | undefined,
  userId: number,
): SplitParticipant | null {
  return (
    (participants ?? []).find((p) => participantMemberIds(p).includes(Number(userId))) ??
    null
  );
}

/**
 * The configured participant a recorded participant settles as today:
 * a person who belongs to a configured group settles as that group,
 * and a group snapshot matching a configured group (same id, or its
 * members all inside one configured group) settles under the
 * configured group and name. Anything else keeps its recorded
 * identity, so a dissolved group's old months still calculate.
 */
export function canonicalParticipant(
  participant: SplitParticipant,
  defaultParticipants: SplitParticipant[] | null | undefined,
): SplitParticipant {
  const defaults = defaultParticipants ?? [];
  if (!isGroupParticipant(participant)) {
    const configured = participantForUser(defaults, participant.userId);
    return configured && isGroupParticipant(configured)
      ? { ...configured, percent: participant.percent }
      : participant;
  }
  const sameGroup = defaults.find(
    (p) => isGroupParticipant(p) && p.id === participant.id,
  );
  if (sameGroup) return { ...sameGroup, percent: participant.percent };
  const containing = defaults.find(
    (p) =>
      isGroupParticipant(p) &&
      participant.memberUserIds.length > 0 &&
      participant.memberUserIds.every((id) => p.memberUserIds.includes(id)),
  );
  return containing
    ? { ...containing, percent: participant.percent }
    : participant;
}

/**
 * A recorded participant list with every entry canonicalized against
 * the configured list, merging entries that land on the same
 * participant (two group members recorded separately become their
 * one group, percents added).
 */
export function canonicalParticipants(
  participants: SplitParticipant[] | null | undefined,
  defaultParticipants: SplitParticipant[] | null | undefined,
): SplitParticipant[] {
  const merged: SplitParticipant[] = [];
  for (const entry of participants ?? []) {
    const canonical = canonicalParticipant(entry, defaultParticipants);
    const existing = merged.find(
      (p) => participantKey(p) === participantKey(canonical),
    );
    if (existing) existing.percent = round2(existing.percent + canonical.percent);
    else merged.push({ ...canonical });
  }
  return merged;
}

/** Round to fillér (2 decimals), the backend's money precision. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Client-generated stable group id. */
export function newGroupParticipantId(): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  return `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface BillShare {
  key: ParticipantKey;
  /** The person, for a person participant; null for a group. */
  userId: number | null;
  groupId: string | null;
  isGroup: boolean;
  name: string;
  memberUserIds: number[];
  percent: number;
  amount: number;
}

export interface SettlementBreakdownBill {
  billId: number;
  name: string;
  total: number;
  paidByUserId: number | null;
  /** The actual person who paid, by name. */
  paidByName: string | null;
  /**
   * Participants the payment is credited to in the balances. The
   * payer's own participant (their group, when they are in one);
   * otherwise the household-side participants (see module doc).
   */
  creditedToKeys: ParticipantKey[];
  creditedToNames: string[];
  /** Member ids behind the credited participants. */
  creditedToUserIds: number[];
  splitRule: UtilitySplitRule;
  shares: BillShare[];
}

export interface ParticipantBalance {
  key: ParticipantKey;
  userId: number | null;
  groupId: string | null;
  isGroup: boolean;
  name: string;
  memberUserIds: number[];
  /** Sum of the shares falling on this participant (paid bills). */
  shareTotal: number;
  /** Sum credited to this participant as paid out. */
  paidTotal: number;
  /** paidTotal - shareTotal. Negative = still owes, positive = is owed. */
  balance: number;
}

export interface SettlementTransfer {
  fromKey: ParticipantKey;
  fromUserId: number | null;
  fromName: string;
  fromMemberUserIds: number[];
  toKey: ParticipantKey;
  toUserId: number | null;
  toName: string;
  toMemberUserIds: number[];
  amount: number;
}

export interface MultiSettlement {
  participantBalances: ParticipantBalance[];
  transfers: SettlementTransfer[];
  /** Paid bills, item by item, behind every subtotal. */
  breakdown: SettlementBreakdownBill[];
  /** Per-participant share of the not-yet-paid bills (not a debt yet). */
  unpaidShares: Array<{
    key: ParticipantKey;
    userId: number | null;
    isGroup: boolean;
    name: string;
    memberUserIds: number[];
    amount: number;
  }>;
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

function cleanMemberIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const ids: number[] = [];
  for (const entry of value) {
    const id = Number(entry);
    if (Number.isFinite(id) && id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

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
 * Parse a participant list from settings/API data. Accepts person
 * rows (`userId`/`user_id`) and group rows (`id`, `name`,
 * `memberUserIds`/`member_user_ids`). A member belongs to at most
 * one participant: the first claim wins, later duplicates drop out
 * (a group left without members drops entirely). Returns null when
 * there is nothing usable; a usable list is rescaled to integer
 * percents summing to 100.
 */
export function normalizeSplitParticipants(value: unknown): SplitParticipant[] | null {
  if (!Array.isArray(value)) return null;
  const claimed = new Set<number>();
  const seenKeys = new Set<string>();
  const parsed: SplitParticipant[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const percent = clampPercent(Number(row.percent));
    const memberIds = cleanMemberIds(row.memberUserIds ?? row.member_user_ids);
    const hasGroupShape =
      row.memberUserIds !== undefined || row.member_user_ids !== undefined;
    if (hasGroupShape) {
      const members = memberIds.filter((id) => !claimed.has(id));
      if (members.length === 0) continue;
      const rawId = typeof row.id === 'string' ? row.id.trim() : '';
      const id = rawId || `group-${members.join('-')}`;
      if (seenKeys.has(`group:${id}`)) continue;
      seenKeys.add(`group:${id}`);
      members.forEach((memberId) => claimed.add(memberId));
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      parsed.push({ id, name: name || 'Csoport', memberUserIds: members, percent });
      continue;
    }
    const userId = Number(row.userId ?? row.user_id);
    if (!Number.isFinite(userId) || userId <= 0 || claimed.has(userId)) continue;
    claimed.add(userId);
    parsed.push({ userId, percent });
  }
  if (parsed.length === 0) return null;
  const percents = weightsToPercents(parsed.map((p) => p.percent));
  return parsed.map((p, i) => ({ ...p, percent: percents[i] ?? 0 }));
}

/** Parse a private-bill group bearer snapshot; null when unusable. */
export function normalizePrivateOwnerParticipant(
  value: unknown,
): UtilityPrivateOwnerParticipant | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const memberUserIds = cleanMemberIds(row.memberUserIds ?? row.member_user_ids);
  if (memberUserIds.length === 0) return null;
  const rawId = typeof row.id === 'string' ? row.id.trim() : '';
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  return {
    id: rawId || `group-${memberUserIds.join('-')}`,
    name: name || 'Csoport',
    memberUserIds,
  };
}

/** A participant as stored in household settings (snake_case). */
export function participantToSetting(
  participant: SplitParticipant,
): UtilitySplitParticipantSetting {
  return isGroupParticipant(participant)
    ? {
        id: participant.id,
        name: participant.name,
        member_user_ids: [...participant.memberUserIds],
        percent: participant.percent,
      }
    : { user_id: participant.userId, percent: participant.percent };
}

/** Equal integer percents for the given members, summing to 100. */
export function equalSplit(userIds: number[]): SplitParticipant[] {
  const percents = weightsToPercents(userIds.map(() => 1));
  return userIds.map((userId, i) => ({ userId, percent: percents[i] ?? 0 }));
}

const lockedKeySet = (lockedIds: Iterable<number | string>): Set<ParticipantKey> =>
  new Set([...lockedIds].map(toParticipantKey));

/**
 * Move one participant to `newPercent`, redistributing the
 * difference over the other unlocked participants in proportion to
 * their current percents (equally when they are all at zero). Locked
 * participants never move, so the moved value is capped at
 * `100 - lockedSum`. A locked participant cannot be moved at all.
 * The result always sums to exactly 100. `changedId` is a
 * participant key, or a user id for a person participant.
 */
export function redistributePercents(
  participants: SplitParticipant[],
  changedId: number | string,
  newPercent: number,
  lockedIds: Iterable<number | string> = [],
): SplitParticipant[] {
  const locked = lockedKeySet(lockedIds);
  const changedKey = toParticipantKey(changedId);
  if (locked.has(changedKey)) return participants.map((p) => ({ ...p }));
  const changed = participants.find((p) => participantKey(p) === changedKey);
  if (!changed) return participants.map((p) => ({ ...p }));

  const lockedSum = participants
    .filter((p) => participantKey(p) !== changedKey && locked.has(participantKey(p)))
    .reduce((s, p) => s + p.percent, 0);
  const others = participants.filter(
    (p) => participantKey(p) !== changedKey && !locked.has(participantKey(p)),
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
  const otherByKey = new Map(
    others.map((p, i) => [participantKey(p), otherPercents[i] ?? 0]),
  );

  return participants.map((p) => {
    const key = participantKey(p);
    if (key === changedKey) return { ...p, percent: target };
    if (locked.has(key)) return { ...p };
    return { ...p, percent: otherByKey.get(key) ?? 0 };
  });
}

/**
 * Equal percents for everyone, except locked participants keep
 * theirs and the unlocked share the remainder equally.
 */
export function equalizePercents(
  participants: SplitParticipant[],
  lockedIds: Iterable<number | string> = [],
): SplitParticipant[] {
  const locked = lockedKeySet(lockedIds);
  const lockedSum = participants
    .filter((p) => locked.has(participantKey(p)))
    .reduce((s, p) => s + p.percent, 0);
  const unlocked = participants.filter((p) => !locked.has(participantKey(p)));
  if (unlocked.length === 0) return participants.map((p) => ({ ...p }));
  const pool = Math.max(0, 100 - lockedSum);
  const percents = largestRemainderRound(
    unlocked.map(() => pool / unlocked.length),
    pool,
  );
  const byKey = new Map(unlocked.map((p, i) => [participantKey(p), percents[i] ?? 0]));
  return participants.map((p) =>
    locked.has(participantKey(p))
      ? { ...p }
      : { ...p, percent: byKey.get(participantKey(p)) ?? 0 },
  );
}

/**
 * Add a participant (a person by user id, or a whole participant
 * such as a new group) with an equal-ish share (100 / new count);
 * the share is taken from the existing participants proportionally.
 * A member already claimed by another participant is never added
 * twice.
 */
export function addParticipant(
  participants: SplitParticipant[],
  participant: number | SplitParticipant,
): SplitParticipant[] {
  const incoming: SplitParticipant =
    typeof participant === 'number'
      ? { userId: Number(participant), percent: 0 }
      : participant;
  const claimed = new Set(participants.flatMap(participantMemberIds));
  if (participantMemberIds(incoming).some((id) => claimed.has(id))) {
    return participants.map((p) => ({ ...p }));
  }
  if (participants.length === 0) return [{ ...incoming, percent: 100 }];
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
    { ...incoming, percent: newPercent },
  ];
}

/** Remove a participant; their percent spreads over the rest proportionally. */
export function removeParticipant(
  participants: SplitParticipant[],
  participantId: number | string,
): SplitParticipant[] {
  const key = toParticipantKey(participantId);
  const rest = participants.filter((p) => participantKey(p) !== key);
  if (rest.length === 0) return [];
  if (rest.length === participants.length) return participants.map((p) => ({ ...p }));
  const percents = weightsToPercents(rest.map((p) => p.percent));
  return rest.map((p, i) => ({ ...p, percent: percents[i] ?? 0 }));
}

/**
 * Split a group participant into its members as standalone persons,
 * sharing the group's percent equally (then adjustable by slider).
 * Only the participant list changes; bills already recorded keep
 * their own snapshot, so old months calculate as before.
 */
export function splitGroupParticipant(
  participants: SplitParticipant[],
  groupId: string,
): SplitParticipant[] {
  const key = toParticipantKey(groupId.includes(':') ? groupId : `group:${groupId}`);
  const group = participants.find(
    (p): p is SplitGroupParticipant => isGroupParticipant(p) && participantKey(p) === key,
  );
  if (!group) return participants.map((p) => ({ ...p }));
  const percents = largestRemainderRound(
    group.memberUserIds.map(() => group.percent / group.memberUserIds.length),
    group.percent,
  );
  const persons: SplitParticipant[] = group.memberUserIds.map((userId, i) => ({
    userId,
    percent: percents[i] ?? 0,
  }));
  return participants.flatMap((p) => (participantKey(p) === key ? persons : [{ ...p }]));
}

/**
 * Create or update a group participant, absorbing any standalone
 * person participants picked as members: their rows disappear and
 * their percents add up into the group's percent, so converting
 * existing participants into a group keeps the total at 100 without
 * rebalancing anyone else. A brand-new group with no absorbed
 * persons gets an equal-ish share like any added participant.
 */
export function upsertGroupParticipant(
  participants: SplitParticipant[],
  group: { id?: string; name: string; memberUserIds: number[] },
): SplitParticipant[] {
  const editingKey = group.id ? `group:${group.id}` : null;
  const absorbed = participants.filter(
    (p) =>
      !isGroupParticipant(p) &&
      participantKey(p) !== editingKey &&
      group.memberUserIds.includes(p.userId),
  );
  const absorbedPercent = absorbed.reduce((sum, p) => sum + p.percent, 0);
  const rest = participants.filter((p) => !absorbed.includes(p));
  if (editingKey && rest.some((p) => participantKey(p) === editingKey)) {
    return rest.map((p) =>
      participantKey(p) === editingKey && isGroupParticipant(p)
        ? {
            ...p,
            name: group.name,
            memberUserIds: [...group.memberUserIds],
            percent: p.percent + absorbedPercent,
          }
        : p,
    );
  }
  const created: SplitGroupParticipant = {
    id: group.id ?? newGroupParticipantId(),
    name: group.name,
    memberUserIds: [...group.memberUserIds],
    percent: absorbedPercent,
  };
  return absorbed.length > 0 ? [...rest, created] : addParticipant(participants, created);
}

function participantSignature(participant: SplitParticipant): string {
  return isGroupParticipant(participant)
    ? `${participantKey(participant)}|${participant.name}|${[...participant.memberUserIds].sort((a, b) => a - b).join(',')}|${participant.percent}`
    : `${participantKey(participant)}|${participant.percent}`;
}

/** Same participants with the same percents, regardless of order. */
export function participantsEqual(
  a: SplitParticipant[] | null | undefined,
  b: SplitParticipant[] | null | undefined,
): boolean {
  if (!a || !b) return !a && !b;
  if (a.length !== b.length) return false;
  const signatures = new Set(b.map(participantSignature));
  return a.every((p) => signatures.has(participantSignature(p)));
}

/** "50/30/20" for a participant list, in list order. */
export function splitPercentsLabel(
  participants: Array<{ percent: number }>,
): string {
  return participants.map((p) => p.percent).join('/');
}

/**
 * The legacy single-partner fields derived from a participant list,
 * kept in sync on save for older readers: the partial participant
 * when there is one, else the previously configured partner when
 * still taking part, else the second participant's first member.
 * The share is that participant's percent.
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
  const partials = participants.filter(
    (p) => !isGroupParticipant(p) && roleOf(p.userId) === 'partial',
  );
  const currentParticipant =
    currentPartnerId != null ? participantForUser(participants, currentPartnerId) : null;
  const chosen =
    partials.find((p) => !isGroupParticipant(p) && p.userId === currentPartnerId) ??
    partials[0] ??
    currentParticipant ??
    participants[1] ??
    participants[0];
  const partnerId =
    currentPartnerId != null && participantMemberIds(chosen).includes(currentPartnerId)
      ? currentPartnerId
      : (participantMemberIds(chosen)[0] ?? null);
  return { partnerId, partnerSharePercent: chosen.percent };
}

/**
 * The participant list a legacy partner + percent setting means,
 * mirroring the backend derivation exactly: two people — the
 * household side represented by the default payer (or the first
 * non-partner, non-partial member) with the remainder percent, and
 * the partner with their percent. Other household members do not
 * silently become participants. Null when no partner is configured.
 */
export function defaultParticipantsFromLegacy(input: {
  partnerId: number | null;
  partnerSharePercent: number;
  members: Array<{ id: number; role?: string }>;
  defaultPayerId?: number | null;
}): SplitParticipant[] | null {
  const { partnerId, members } = input;
  if (partnerId == null) return null;
  const partnerPercent = clampPercent(input.partnerSharePercent);
  const householdSide = members.filter(
    (m) => Number(m.id) !== Number(partnerId) && m.role !== 'partial',
  );
  const representative =
    householdSide.find((m) => Number(m.id) === Number(input.defaultPayerId)) ??
    householdSide[0] ??
    members.find((m) => Number(m.id) !== Number(partnerId));
  if (!representative) {
    return [{ userId: Number(partnerId), percent: 100 }];
  }
  return [
    { userId: Number(representative.id), percent: 100 - partnerPercent },
    { userId: Number(partnerId), percent: partnerPercent },
  ];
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

function partialIds(ctx: SplitContext): Set<number> {
  return new Set(
    ctx.members.filter((m) => m.role === 'partial').map((m) => Number(m.id)),
  );
}

/**
 * The household-side participants from the configured default list:
 * everyone in it who is neither the legacy partner's participant
 * nor a partial participant. This — not the member list — decides
 * who bears the household side, so Settings and the Rezsi page
 * always agree.
 */
/**
 * The one household-side participant when there is exactly one (a
 * group, typically): legacy "household side" wording then names
 * that participant instead of a generic household label.
 */
export function singleHouseholdSideParticipant(
  ctx: SplitContext,
): SplitParticipant | null {
  const pool = householdSideParticipants(ctx);
  return pool.length === 1 ? pool[0] : null;
}

export interface RecordedTransfer {
  from_user_id: number | null;
  from_name: string;
  from_participant_id?: string | null;
  to_user_id: number | null;
  to_name: string;
  to_participant_id?: string | null;
  amount: number;
}

export interface CanonicalTransfer {
  fromUserId: number | null;
  fromName: string;
  fromMemberUserIds: number[];
  toUserId: number | null;
  toName: string;
  toMemberUserIds: number[];
  amount: number;
}

/**
 * A settlement transfer as recorded by the backend, renamed to the
 * participants configured today: a group member settles as their
 * group, and a legacy household-side transfer names the single
 * household-side participant (the group) instead of a generic
 * household label. Amounts never change.
 */
export function canonicalRecordedTransfers(
  transfers: RecordedTransfer[] | null | undefined,
  ctx: SplitContext,
): CanonicalTransfer[] {
  const resolveSide = (
    participantId: string | null | undefined,
    userId: number | null,
    name: string,
  ): { userId: number | null; name: string; memberUserIds: number[] } => {
    const defaults = ctx.defaultParticipants ?? [];
    const byParticipantId = participantId
      ? defaults.find(
          (p) =>
            participantKey(p) === participantId ||
            (isGroupParticipant(p) && p.id === participantId) ||
            (!isGroupParticipant(p) && participantId === `u${p.userId}`),
        )
      : undefined;
    const byUser =
      userId != null ? participantForUser(defaults, Number(userId)) : null;
    const memberByName = ctx.members.find((m) => m.name === name);
    const byMemberName = memberByName
      ? participantForUser(defaults, Number(memberByName.id))
      : null;
    const isHouseholdSide =
      participantId === 'household' ||
      (userId == null &&
        (name === 'Háztartás' || name === ctx.householdSideName));
    const participant =
      byParticipantId ??
      byUser ??
      (byMemberName && isGroupParticipant(byMemberName) ? byMemberName : null) ??
      (isHouseholdSide ? singleHouseholdSideParticipant(ctx) : null);
    if (participant) {
      return {
        userId: isGroupParticipant(participant) ? null : participant.userId,
        name: participantName(participant, ctx.members),
        memberUserIds: participantMemberIds(participant),
      };
    }
    return {
      userId: userId != null ? Number(userId) : null,
      name,
      memberUserIds: userId != null ? [Number(userId)] : [],
    };
  };
  return (transfers ?? []).map((transfer) => {
    const from = resolveSide(
      transfer.from_participant_id,
      transfer.from_user_id,
      transfer.from_name,
    );
    const to = resolveSide(
      transfer.to_participant_id,
      transfer.to_user_id,
      transfer.to_name,
    );
    return {
      fromUserId: from.userId,
      fromName: from.name,
      fromMemberUserIds: from.memberUserIds,
      toUserId: to.userId,
      toName: to.name,
      toMemberUserIds: to.memberUserIds,
      amount: transfer.amount,
    };
  });
}

function householdSideParticipants(ctx: SplitContext): SplitParticipant[] {
  const partials = partialIds(ctx);
  return (ctx.defaultParticipants ?? []).filter((p) => {
    if (ctx.partnerId != null && participantMemberIds(p).includes(ctx.partnerId)) {
      return false;
    }
    return !(!isGroupParticipant(p) && partials.has(p.userId));
  });
}

/**
 * Percents for an amount borne by the household side: the
 * household-side participants in proportion to their default
 * percents. Without a configured list, the first household-side
 * member represents the side alone (the legacy two-side meaning),
 * never every member at once.
 */
function householdSidePercents(ctx: SplitContext, percentTotal: number): SplitParticipant[] {
  const pool = householdSideParticipants(ctx);
  if (pool.length > 0) {
    const weightSum = pool.reduce((s, p) => s + p.percent, 0);
    const percents = largestRemainderRound(
      pool.map((p) =>
        weightSum > 0 ? (p.percent / weightSum) * percentTotal : percentTotal / pool.length,
      ),
      percentTotal,
    );
    return pool.map((p, i) => ({ ...p, percent: percents[i] ?? 0 }));
  }
  const representative = householdSideIds(ctx)[0];
  return representative != null
    ? [{ userId: representative, percent: percentTotal }]
    : [];
}

/**
 * The participant a person settles as, or null when they do not
 * take part personally: their default-list participant (their
 * group, when they are in one), the legacy partner, or a partial
 * participant. A full member outside the list does not take part —
 * their payments and private costs count for the household side
 * instead.
 */
function settlingParticipant(ctx: SplitContext, userId: number): SplitParticipant | null {
  const configured = participantForUser(ctx.defaultParticipants, userId);
  if (configured) return configured;
  if (userId === ctx.partnerId || partialIds(ctx).has(userId)) {
    return { userId, percent: 0 };
  }
  return null;
}

/**
 * The percent shares one bill falls into, by participant. See the
 * module doc for the legacy rules. Percents sum to 100 whenever the
 * bill can be attributed at all.
 */
export function billSharePercents(
  bill: Pick<UtilityBill, 'splitRule' | 'partnerSharePercent'> & {
    splitParticipants?: SplitParticipant[] | null;
    privateOwnerUserId?: number | null;
    privateOwnerParticipant?: UtilityPrivateOwnerParticipant | null;
  },
  ctx: SplitContext,
): SplitParticipant[] {
  if (bill.splitRule !== 'shared') {
    const groupBearer = normalizePrivateOwnerParticipant(bill.privateOwnerParticipant);
    if (groupBearer) {
      return [
        canonicalParticipant(
          { ...groupBearer, percent: 100 },
          ctx.defaultParticipants,
        ),
      ];
    }
    const owner =
      bill.privateOwnerUserId ??
      (bill.splitRule === 'partner-private' ? ctx.partnerId : null);
    if (owner != null) {
      // A person in a group participant: the group bears it. A
      // standalone participant / partner / partial bears it alone.
      // The configured list decides, never a stale person snapshot
      // recorded on the bill before the group existed.
      const bearer = settlingParticipant(ctx, Number(owner));
      if (bearer) return [{ ...bearer, percent: 100 }];
    }
    // No recorded owner, or an owner who is a full member outside
    // the participant list: the household-side participants bear it
    // (mirrors the backend), so the owner name shown and the
    // settlement participants always agree.
    return householdSidePercents(ctx, 100);
  }

  const own = normalizeSplitParticipants(bill.splitParticipants);
  if (own) return canonicalParticipants(own, ctx.defaultParticipants);

  if (ctx.partnerId == null) {
    // No legacy partner: the household default is the whole rule.
    return ctx.defaultParticipants ? ctx.defaultParticipants.map((p) => ({ ...p })) : [];
  }

  // Legacy shared bill: the partner's snapshotted percent (to the
  // partner's participant), and the remainder over the
  // household-side participants in proportion to their default
  // percents (the side's representative alone when no default list
  // is configured).
  const partnerPercent = clampPercent(bill.partnerSharePercent ?? 50);
  const partnerParticipant = participantForUser(ctx.defaultParticipants, ctx.partnerId);
  const partnerShare: SplitParticipant = partnerParticipant
    ? { ...partnerParticipant, percent: partnerPercent }
    : { userId: ctx.partnerId, percent: partnerPercent };
  return [partnerShare, ...householdSidePercents(ctx, 100 - partnerPercent)];
}

/**
 * One bill's shares with amounts summing exactly to the bill total.
 * Amounts keep fillér precision (largest remainder over cents),
 * matching the backend: rounding every bill to whole Ft first would
 * drift a month of odd 50/50 bills several Ft away from the amount
 * the backend records at settlement. Display rounds to whole Ft.
 */
export function billShares(
  bill: UtilityBill,
  ctx: SplitContext,
): BillShare[] {
  const percents = billSharePercents(bill, ctx);
  const amounts = largestRemainderRound(
    percents.map((p) => bill.total * p.percent),
    Math.round(bill.total * 100),
  ).map((cents) => cents / 100);
  return percents.map((p, i) => ({
    key: participantKey(p),
    userId: isGroupParticipant(p) ? null : p.userId,
    groupId: isGroupParticipant(p) ? p.id : null,
    isGroup: isGroupParticipant(p),
    name: participantName(p, ctx.members),
    memberUserIds: participantMemberIds(p),
    percent: p.percent,
    amount: amounts[i] ?? 0,
  }));
}

interface PaidCredit {
  participant: SplitParticipant;
  amount: number;
}

/**
 * Who a paid bill's money is credited to, by participant and
 * amount. The configured participant list is the single source of
 * who takes part: a payer in it is credited to their participant
 * (their group, when they are in one — the bill's own snapshot
 * first, then the default list); the legacy partner / a partial
 * participant is credited personally; a full member outside the
 * list who paid — like a legacy household-side payment without a
 * person — is credited over the household-side participants in
 * proportion to their percents, so paying a bill never silently
 * adds a settlement participant who is not in Settings. The
 * breakdown still names the actual payer.
 */
function paidCredits(bill: UtilityBill, ctx: SplitContext): PaidCredit[] {
  const householdSideCredits = (): PaidCredit[] => {
    const pool = householdSideParticipants(ctx);
    if (pool.length > 0) {
      const weightSum = pool.reduce((s, p) => s + p.percent, 0);
      const amounts = largestRemainderRound(
        pool.map((p) =>
          weightSum > 0
            ? (bill.total * 100 * p.percent) / weightSum
            : (bill.total * 100) / pool.length,
        ),
        Math.round(bill.total * 100),
      );
      return pool.map((p, i) => ({
        participant: p,
        amount: (amounts[i] ?? 0) / 100,
      }));
    }
    const representative = householdSideIds(ctx)[0];
    return representative != null
      ? [{ participant: { userId: representative, percent: 100 }, amount: bill.total }]
      : [];
  };

  if (bill.paidByUserId != null) {
    const payerId = Number(bill.paidByUserId);
    // The configured list decides who the payment counts for; a
    // stale person snapshot on the bill must not credit a group
    // member separately from their group.
    const participant = settlingParticipant(ctx, payerId);
    if (participant) return [{ participant, amount: bill.total }];
    const credits = householdSideCredits();
    return credits.length > 0
      ? credits
      : [{ participant: { userId: payerId, percent: 100 }, amount: bill.total }];
  }
  if (bill.paidBy === 'partner' && ctx.partnerId != null) {
    const participant =
      participantForUser(ctx.defaultParticipants, ctx.partnerId) ??
      ({ userId: ctx.partnerId, percent: 100 } as SplitParticipant);
    return [{ participant, amount: bill.total }];
  }
  if (bill.paidBy === 'household' || bill.paidBy === 'partner') {
    return householdSideCredits();
  }
  return [];
}

function isPaid(bill: UtilityBill): boolean {
  return bill.paidByUserId != null || bill.paidBy != null;
}

function breakdownBill(bill: UtilityBill, ctx: SplitContext): SettlementBreakdownBill {
  const payerId = bill.paidByUserId != null ? Number(bill.paidByUserId) : null;
  const credits = paidCredits(bill, ctx);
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
            ? (() => {
                const single = singleHouseholdSideParticipant(ctx);
                return single
                  ? participantName(single, ctx.members)
                  : (ctx.householdSideName ?? 'Háztartás');
              })()
            : null,
    creditedToKeys: credits.map((credit) => participantKey(credit.participant)),
    creditedToNames: credits.map((credit) =>
      participantName(credit.participant, ctx.members),
    ),
    creditedToUserIds: credits.flatMap((credit) =>
      participantMemberIds(credit.participant),
    ),
    splitRule: bill.splitRule,
    shares: billShares(bill, ctx),
  };
}

export interface TransferBalance {
  key?: ParticipantKey;
  userId: number | null;
  name: string;
  memberUserIds?: number[];
  balance: number;
}

/** Greedy fewest transfers: biggest debtor pays biggest creditor first. */
export function greedyTransfers(balances: TransferBalance[]): SettlementTransfer[] {
  const keyOf = (b: TransferBalance) => b.key ?? `user:${b.userId}`;
  const debtors = balances
    .filter((b) => round2(b.balance) < 0)
    .map((b) => ({ ...b, remaining: round2(-b.balance) }))
    .sort((a, b) => b.remaining - a.remaining || keyOf(a).localeCompare(keyOf(b)));
  const creditors = balances
    .filter((b) => round2(b.balance) > 0)
    .map((b) => ({ ...b, remaining: round2(b.balance) }))
    .sort((a, b) => b.remaining - a.remaining || keyOf(a).localeCompare(keyOf(b)));
  const transfers: SettlementTransfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = round2(Math.min(debtors[d].remaining, creditors[c].remaining));
    if (amount > 0) {
      transfers.push({
        fromKey: keyOf(debtors[d]),
        fromUserId: debtors[d].userId,
        fromName: debtors[d].name,
        fromMemberUserIds: debtors[d].memberUserIds ?? (debtors[d].userId != null ? [debtors[d].userId as number] : []),
        toKey: keyOf(creditors[c]),
        toUserId: creditors[c].userId,
        toName: creditors[c].name,
        toMemberUserIds: creditors[c].memberUserIds ?? (creditors[c].userId != null ? [creditors[c].userId as number] : []),
        amount,
      });
    }
    debtors[d].remaining = round2(debtors[d].remaining - amount);
    creditors[c].remaining = round2(creditors[c].remaining - amount);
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
  const shareTotals = new Map<ParticipantKey, number>();
  const paidTotals = new Map<ParticipantKey, number>();
  const unpaidTotals = new Map<ParticipantKey, number>();
  // Participant identity (name, members) by key: the default list
  // first, then each bill's own snapshot, so a group keeps the name
  // it had when the bill was recorded.
  const registry = new Map<ParticipantKey, SplitParticipant>();
  const register = (participant: SplitParticipant) => {
    const key = participantKey(participant);
    if (!registry.has(key)) registry.set(key, participant);
  };
  (ctx.defaultParticipants ?? []).forEach(register);

  const breakdown: SettlementBreakdownBill[] = [];
  const unpaidBreakdown: SettlementBreakdownBill[] = [];

  for (const bill of bills) {
    if (isInternetUtilityBillName(bill.type)) continue;
    const entry = breakdownBill(bill, ctx);
    for (const share of entry.shares) {
      register(
        share.isGroup
          ? {
              id: share.groupId ?? share.key,
              name: share.name,
              memberUserIds: share.memberUserIds,
              percent: share.percent,
            }
          : { userId: share.userId ?? 0, percent: share.percent },
      );
    }
    for (const credit of paidCredits(bill, ctx)) register(credit.participant);

    if (!isPaid(bill)) {
      unpaidBreakdown.push(entry);
      for (const share of entry.shares) {
        unpaidTotals.set(share.key, (unpaidTotals.get(share.key) ?? 0) + share.amount);
      }
      continue;
    }
    breakdown.push(entry);
    for (const share of entry.shares) {
      shareTotals.set(share.key, (shareTotals.get(share.key) ?? 0) + share.amount);
    }
    for (const credit of paidCredits(bill, ctx)) {
      const key = participantKey(credit.participant);
      paidTotals.set(key, (paidTotals.get(key) ?? 0) + credit.amount);
    }
  }

  const describe = (key: ParticipantKey) => {
    const participant = registry.get(key);
    if (participant) {
      return {
        userId: isGroupParticipant(participant) ? null : participant.userId,
        groupId: isGroupParticipant(participant) ? participant.id : null,
        isGroup: isGroupParticipant(participant),
        name: participantName(participant, ctx.members),
        memberUserIds: participantMemberIds(participant),
      };
    }
    const userId = key.startsWith('user:') ? Number(key.slice(5)) : null;
    return {
      userId,
      groupId: null,
      isGroup: false,
      name: userId != null ? memberName(ctx, userId) : 'Családtag',
      memberUserIds: userId != null ? [userId] : [],
    };
  };

  // Participant order: default list first, then anyone else who
  // appears, by name — stable between loads.
  const orderedKeys: ParticipantKey[] = [];
  for (const p of ctx.defaultParticipants ?? []) {
    const key = participantKey(p);
    if (!orderedKeys.includes(key)) orderedKeys.push(key);
  }
  const extraKeys = [...new Set([...shareTotals.keys(), ...paidTotals.keys()])]
    .filter((key) => !orderedKeys.includes(key))
    .sort((a, b) => describe(a).name.localeCompare(describe(b).name, 'hu'));
  orderedKeys.push(...extraKeys);

  const participantBalances: ParticipantBalance[] = orderedKeys
    .filter((key) => shareTotals.has(key) || paidTotals.has(key))
    .map((key) => {
      const shareTotal = round2(shareTotals.get(key) ?? 0);
      const paidTotal = round2(paidTotals.get(key) ?? 0);
      return {
        key,
        ...describe(key),
        shareTotal,
        paidTotal,
        balance: paidTotal - shareTotal,
      };
    });

  // Fillér rounding can leave the balances a cent off zero; absorb
  // it on the largest balance so transfers settle exactly.
  const residual = round2(participantBalances.reduce((s, b) => s + b.balance, 0));
  if (residual !== 0 && participantBalances.length > 0) {
    const largest = participantBalances.reduce((a, b) =>
      Math.abs(b.balance) > Math.abs(a.balance) ? b : a,
    );
    largest.balance = round2(largest.balance - residual);
  }

  const orderOf = (key: ParticipantKey) => {
    const idx = orderedKeys.indexOf(key);
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
  };
  const unpaidShares = [...unpaidTotals.entries()]
    .map(([key, amount]) => {
      const info = describe(key);
      return {
        key,
        userId: info.userId,
        isGroup: info.isGroup,
        name: info.name,
        memberUserIds: info.memberUserIds,
        amount: round2(amount),
      };
    })
    .sort((a, b) => orderOf(a.key) - orderOf(b.key) || a.name.localeCompare(b.name, 'hu'));

  return {
    participantBalances,
    transfers: greedyTransfers(participantBalances),
    breakdown,
    unpaidShares,
    unpaidBreakdown,
  };
}
