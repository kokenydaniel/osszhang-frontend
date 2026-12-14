import { paymentTimingBadge } from '@/calculations/budget-insights';
import { formatDate, hasSettlementDate } from '@/utils';

const SHORT_MONTHS = [
  'jan.',
  'febr.',
  'márc.',
  'ápr.',
  'máj.',
  'jún.',
  'júl.',
  'aug.',
  'szept.',
  'okt.',
  'nov.',
  'dec.',
];

/** Compact Hungarian date for bill rows, e.g. "dec. 3." (same as budget rows). */
export function shortUtilityDate(dateStr: string): string {
  const [, month, day] = dateStr.slice(0, 10).split('-').map(Number);
  return month >= 1 && month <= 12 && day >= 1
    ? `${SHORT_MONTHS[month - 1]} ${day}.`
    : formatDate(dateStr);
}

/**
 * Compact paid label for a utility bill row, reusing the budget
 * paymentTimingBadge: "Kifizetve: dec. 3. · 3 nap késéssel",
 * "Kifizetve: dec. 3. · 2 nappal korábban", on time "· határidőre".
 * Null when there is no paid date to show.
 */
export function compactUtilityPaidLabel(
  dueDate: string,
  paidDate: string | null | undefined,
): string | null {
  if (!hasSettlementDate(paidDate)) return null;
  const badge = paymentTimingBadge(dueDate, paidDate);
  const base = `Kifizetve: ${shortUtilityDate(paidDate as string)}`;
  if (!badge) return base;
  return badge.kind === 'on-time' ? `${base} · határidőre` : `${base} · ${badge.label}`;
}
