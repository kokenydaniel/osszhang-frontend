import type { MetricItem } from '@/components/design';
import { ArrowDownLeft, ArrowUpRight, HandCoins, Users } from 'lucide-react';
import type { ReceivableContact, ReceivablesSummary } from '@/types/receivables';
import { formatCurrency } from '@/utils';

function formatMoney(amount: number, currency: string): string {
  return formatCurrency(Math.round(amount), currency);
}

export type ReceivablesInsights = {
  /** Visszakapott / összesen kiadott, 0–100 (%). Kiadvány nélkül 0. */
  collectedShare: number;
  settledCount: number;
  contactCount: number;
  entryCount: number;
  /** Legnagyobb nyitott kintlévőség, ha van. */
  largestOpen: { name: string; outstanding: number } | null;
  /** Legrégebbi tétel dátuma nyitott személynél (esedékesség nincs rögzítve). */
  oldestOpenEntryDate: string | null;
};

export const receivablesCalculations = {
  formatMoney,
  buildMetricStrip(summary: ReceivablesSummary, currency = 'HUF'): MetricItem[] {
    return [
      {
        label: 'Összes kintlévőség',
        value: formatMoney(summary.totalOutstanding, currency),
        hint: 'Amit még nem kaptál vissza',
        icon: HandCoins,
        tone: summary.totalOutstanding > 0 ? 'warning' : 'success',
      },
      {
        label: 'Nyitott ügyek',
        value: String(summary.openContactCount),
        hint: 'Személy, akinél van hátralék',
        icon: Users,
        tone: summary.openContactCount > 0 ? 'warning' : 'default',
      },
      {
        label: 'Összesen kiadva',
        value: formatMoney(summary.totalLent, currency),
        hint: 'Eddigi kölcsönök és előlegek',
        icon: ArrowUpRight,
        tone: 'info',
      },
      {
        label: 'Visszafizetve',
        value: formatMoney(summary.totalRepaid, currency),
        hint: 'Már visszakapott összeg',
        icon: ArrowDownLeft,
        tone: 'success',
      },
    ];
  },

  /** Egy személy visszafizetési aránya 0–100 (%); kiadvány nélkül rendezve 100, nyitva 0. */
  repaidShare(contact: Pick<ReceivableContact, 'totalLent' | 'totalRepaid' | 'isSettled'>): number {
    if (contact.totalLent <= 0) return contact.isSettled ? 100 : 0;
    return Math.min(100, Math.max(0, (contact.totalRepaid / contact.totalLent) * 100));
  },

  buildInsights(contacts: ReceivableContact[], summary: ReceivablesSummary): ReceivablesInsights {
    const open = contacts.filter((c) => !c.isSettled && c.outstanding > 0);
    const largest = open.reduce<ReceivableContact | null>(
      (best, c) => (best === null || c.outstanding > best.outstanding ? c : best),
      null,
    );
    const openEntryDates = open.flatMap((c) => c.entries.map((e) => e.entryDate)).filter(Boolean);
    return {
      collectedShare:
        summary.totalLent > 0
          ? Math.min(100, Math.max(0, (summary.totalRepaid / summary.totalLent) * 100))
          : 0,
      settledCount: contacts.filter((c) => c.isSettled).length,
      contactCount: summary.contactCount,
      entryCount: contacts.reduce((sum, c) => sum + c.entries.length, 0),
      largestOpen: largest ? { name: largest.name, outstanding: largest.outstanding } : null,
      oldestOpenEntryDate: openEntryDates.length > 0 ? [...openEntryDates].sort()[0] : null,
    };
  },

  sortContacts(contacts: ReceivableContact[]): ReceivableContact[] {
    return [...contacts].sort((a, b) => {
      if (a.isSettled !== b.isSettled) return a.isSettled ? 1 : -1;
      if (b.outstanding !== a.outstanding) return b.outstanding - a.outstanding;
      return a.name.localeCompare(b.name, 'hu');
    });
  },
};
