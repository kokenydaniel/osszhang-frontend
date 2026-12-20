import type { UtilityBill } from '@/types/utilities';

/**
 * Likely-duplicate detection for utility bills in one month list.
 *
 * Two bills look like the same bill recorded twice when they carry the
 * same normalized name and the same total, and either fall due in the
 * same month or their recorded billing periods overlap. Detection
 * only flags — merging is always the user's explicit choice.
 *
 * Records that are provably different contracts are never flagged:
 * different configured services, different attached meters, or a
 * different bearer (a separate person's private contract beside a
 * shared one with the same name and amount stays separate).
 */

/** "Gáz " / "gaz" / "GÁZ" are the same name; "Nyaraló gáz" is not. */
export function normalizeBillTypeName(type: string | null | undefined): string {
  return (type ?? '')
    .trim()
    .toLocaleLowerCase('hu-HU')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .trim();
}

function bearerIdentity(bill: UtilityBill): string {
  if (bill.privateOwnerParticipant) return `group:${bill.privateOwnerParticipant.id}`;
  if (bill.privateOwnerUserId != null) return `user:${bill.privateOwnerUserId}`;
  return bill.splitRule;
}

function periodsOverlap(a: UtilityBill, b: UtilityBill): boolean {
  const aStart = a.periodStart?.slice(0, 10);
  const aEnd = a.periodEnd?.slice(0, 10);
  const bStart = b.periodStart?.slice(0, 10);
  const bEnd = b.periodEnd?.slice(0, 10);
  if (!aStart || !aEnd || !bStart || !bEnd) return false;
  return aStart <= bEnd && bStart <= aEnd;
}

export function isLikelyDuplicatePair(a: UtilityBill, b: UtilityBill): boolean {
  if (a.id === b.id) return false;
  if (a.total === 0 || a.total !== b.total) return false;
  const name = normalizeBillTypeName(a.type);
  if (!name || name !== normalizeBillTypeName(b.type)) return false;
  // Provably different contracts/bearers are not duplicates.
  if (a.serviceId != null && b.serviceId != null && a.serviceId !== b.serviceId) return false;
  if (a.meterId != null && b.meterId != null && a.meterId !== b.meterId) return false;
  if (bearerIdentity(a) !== bearerIdentity(b)) return false;
  const sameDueMonth = a.dueDate.slice(0, 7) !== '' && a.dueDate.slice(0, 7) === b.dueDate.slice(0, 7);
  return sameDueMonth || periodsOverlap(a, b);
}

/**
 * For each flagged bill, the other bills it likely duplicates.
 * Input order is preserved, so the first partner is stable.
 */
export function likelyDuplicatePartners(
  bills: UtilityBill[],
): Map<number, UtilityBill[]> {
  const partners = new Map<number, UtilityBill[]>();
  for (let i = 0; i < bills.length; i += 1) {
    for (let j = i + 1; j < bills.length; j += 1) {
      if (!isLikelyDuplicatePair(bills[i], bills[j])) continue;
      partners.set(bills[i].id, [...(partners.get(bills[i].id) ?? []), bills[j]]);
      partners.set(bills[j].id, [...(partners.get(bills[j].id) ?? []), bills[i]]);
    }
  }
  return partners;
}

const isPaid = (bill: UtilityBill): boolean =>
  Boolean(bill.paidDate) || bill.paidBy != null || bill.paidByUserId != null;

/**
 * Which of the pair the merge modal preselects to keep: the item with
 * both document and meter attached wins (it carries the evidence),
 * otherwise the paid one; document, then meter, then the earlier
 * recorded item break remaining ties. The user can always switch —
 * whatever the kept item lacks is filled from the other on merge.
 */
export function defaultKeepBill(a: UtilityBill, b: UtilityBill): UtilityBill {
  const score = (bill: UtilityBill): number =>
    (bill.documentExtractionId != null && bill.meterId != null ? 8 : 0)
    + (isPaid(bill) ? 4 : 0)
    + (bill.documentExtractionId != null ? 2 : 0)
    + (bill.meterId != null ? 1 : 0);
  if (score(a) !== score(b)) return score(a) > score(b) ? a : b;
  return a.id <= b.id ? a : b;
}
