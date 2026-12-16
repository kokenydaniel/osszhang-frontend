'use client';

import Link from 'next/link';
import classNames from 'classnames';
import { Check } from 'lucide-react';
import { formatTransactionAmount, toHuf } from '@/utils/money';
import { formatDate, formatHUF } from '@/utils';
import { Button } from '@/components/ui/button';
import type { DashboardUnpaidItem } from '@/helpers/dashboard-types';

type Props = {
  unpaidItemsList: DashboardUnpaidItem[];
  todayStr: string;
  exchangeRates: Record<string, number>;
  handlePayItem: (item: DashboardUnpaidItem) => void | Promise<void>;
  isReader: boolean;
};

const VISIBLE_COUNT = 6;

function daysUntil(dueDate: string, todayStr: string): number {
  const due = Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${todayStr.slice(0, 10)}T00:00:00Z`);
  return Math.round((due - today) / 86_400_000);
}

function duePill(days: number): { label: string; className: string } {
  if (days < 0) return { label: 'lejárt', className: 'bg-[#FBE5E8] text-[#DE3B4B]' };
  if (days === 0) return { label: 'ma', className: 'bg-[#FEF3E2] text-[#9A5F04]' };
  if (days === 1) return { label: 'holnap', className: 'bg-[#FEF3E2] text-[#9A5F04]' };
  return { label: `${days} nap`, className: 'bg-[#E3EEF9] text-[#125E9F]' };
}

/**
 * The single upcoming-payments list: every unpaid item of the month,
 * nearest first. The first few are itemised with a pay action, the
 * rest is one remainder row — nothing is repeated in a second panel.
 */
export function DashboardUnpaidSection({
  unpaidItemsList,
  todayStr,
  exchangeRates,
  handlePayItem,
  isReader,
}: Props) {
  const visible = unpaidItemsList.slice(0, VISIBLE_COUNT);
  const rest = unpaidItemsList.slice(VISIBLE_COUNT);
  const restTotal = Math.round(
    rest.reduce((sum, item) => sum + toHuf(item.amount, item.currency, exchangeRates), 0),
  );

  return (
    <section
      aria-label="Következő esedékesek"
      className="min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white p-4 sm:p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-bold leading-tight text-[#13233B]">
          Következő esedékesek
        </h2>
        <Link
          href="/budget"
          className="inline-flex min-h-11 shrink-0 items-center text-[13px] font-bold text-[#125E9F] hover:underline"
        >
          Költségvetés
        </Link>
      </div>

      {unpaidItemsList.length === 0 ? (
        <p className="mt-2 text-sm text-[#5A6B84]">
          Minden rendezve — ebben a hónapban nincs fizetendő tétel.
        </p>
      ) : (
        <ul className="divide-y divide-[#D9E2EF]">
          {visible.map((item) => {
            const days = daysUntil(item.dueDate, todayStr);
            const pill = duePill(days);
            return (
              <li
                key={`${item.type}-${item.id}`}
                className="flex items-center gap-2.5 py-2.5 first:pt-1 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold text-[#13233B]">
                    {item.description}
                  </div>
                  <div className="truncate text-xs text-[#5A6B84]">
                    {formatDate(item.dueDate)} · {item.category}
                  </div>
                </div>
                <span
                  className={classNames(
                    'shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold',
                    pill.className,
                  )}
                >
                  {pill.label}
                </span>
                <span className="shrink-0 whitespace-nowrap text-right text-[15px] font-extrabold tabular-nums text-[#13233B]">
                  {formatTransactionAmount(item.amount, item.currency, exchangeRates)}
                </span>
                {isReader ? null : (
                  <Button
                    variant="outline"
                    className="min-h-11 shrink-0 gap-1 px-2.5 text-[#177A4C] hover:bg-[#E7F6EE] hover:text-[#177A4C]"
                    onClick={() => handlePayItem(item)}
                    aria-label={`Kifizetve jelölés: ${item.description}`}
                    title="Kifizetve"
                  >
                    <Check size={15} />
                    <span className="max-sm:hidden">Kifizetve</span>
                  </Button>
                )}
              </li>
            );
          })}
          {rest.length > 0 ? (
            <li className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
              <span className="min-w-0 text-sm text-[#5A6B84]">
                Egyéb fizetendő a hónapban · {rest.length} tétel
              </span>
              <span className="shrink-0 whitespace-nowrap text-[15px] font-extrabold tabular-nums text-[#13233B]">
                {formatHUF(restTotal)}
              </span>
            </li>
          ) : null}
        </ul>
      )}
    </section>
  );
}
