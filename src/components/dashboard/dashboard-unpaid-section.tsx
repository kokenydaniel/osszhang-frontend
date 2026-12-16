'use client';

import { useState } from 'react';
import Link from 'next/link';
import classNames from 'classnames';
import { Check, ChevronDown } from 'lucide-react';
import { formatTransactionAmount, toHuf } from '@/utils/money';
import { formatDate, formatHUF } from '@/utils';
import type { DashboardUnpaidItem } from '@/helpers/dashboard-types';

type Props = {
  unpaidItemsList: DashboardUnpaidItem[];
  todayStr: string;
  exchangeRates: Record<string, number>;
  handlePayItem: (item: DashboardUnpaidItem) => void | Promise<void>;
  isReader: boolean;
  monthLabel?: string;
};

const VISIBLE_COUNT = 4;

function daysUntil(dueDate: string, todayStr: string): number {
  const due = Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${todayStr.slice(0, 10)}T00:00:00Z`);
  return Math.round((due - today) / 86_400_000);
}

function duePill(days: number): { label: string; className: string } {
  // Red only when overdue; today/tomorrow is a warning, later is calm blue.
  if (days < 0) return { label: 'lejárt', className: 'bg-[#FDECEC] text-[#C62828]' };
  if (days === 0) return { label: 'ma', className: 'bg-[#FFF3E0] text-[#B45309]' };
  if (days === 1) return { label: 'holnap', className: 'bg-[#FFF3E0] text-[#B45309]' };
  return { label: `${days} nap`, className: 'bg-[#E3EEF9] text-[#125E9F]' };
}

/**
 * The single upcoming-payments list: every unpaid item of the month,
 * nearest first. The header carries the month total + count (so it
 * cannot be confused with the 7-day KPI), the first few items are
 * shown and the rest expands in place — nothing is truncated away.
 * Paying is one icon button; readers see no button.
 */
export function DashboardUnpaidSection({
  unpaidItemsList,
  todayStr,
  exchangeRates,
  handlePayItem,
  isReader,
  monthLabel,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? unpaidItemsList : unpaidItemsList.slice(0, VISIBLE_COUNT);
  const rest = unpaidItemsList.slice(VISIBLE_COUNT);
  const monthTotal = Math.round(
    unpaidItemsList.reduce(
      (sum, item) => sum + toHuf(item.amount, item.currency, exchangeRates),
      0,
    ),
  );
  const restTotal = Math.round(
    rest.reduce((sum, item) => sum + toHuf(item.amount, item.currency, exchangeRates), 0),
  );

  return (
    <section
      aria-label="Következő esedékesek"
      className="min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold leading-tight text-[#13233B]">
            Következő esedékesek
          </h2>
          {unpaidItemsList.length > 0 ? (
            <p className="mt-0.5 text-[13px] text-[#5A6B84]">
              {monthLabel ? `${monthLabel} összesen ` : 'A hónapban összesen '}
              <b className="whitespace-nowrap tabular-nums text-[#13233B]">
                {formatHUF(monthTotal)}
              </b>{' '}
              · {unpaidItemsList.length} tétel
            </p>
          ) : null}
        </div>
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
        <>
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
                    <button
                      type="button"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#BFE3CD] bg-[#E7F6EC] text-[#177A4C] hover:bg-[#D6EFDF]"
                      onClick={() => handlePayItem(item)}
                      aria-label={`Kifizetve: ${item.description}`}
                      title="Kifizetve"
                    >
                      <Check size={17} strokeWidth={2.5} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {rest.length > 0 ? (
            <button
              type="button"
              onClick={() => setExpanded((current) => !current)}
              aria-expanded={expanded}
              className="mt-1 flex min-h-11 w-full items-center gap-1 text-left text-[13.5px] font-bold text-[#125E9F] hover:underline"
            >
              <ChevronDown
                size={15}
                aria-hidden
                className={classNames('shrink-0 transition-transform', expanded && 'rotate-180')}
              />
              {expanded ? (
                'Kevesebb tétel'
              ) : (
                <span>
                  További {rest.length} tétel ·{' '}
                  <span className="whitespace-nowrap tabular-nums">{formatHUF(restTotal)}</span>
                </span>
              )}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
