'use client';

import { useMemo, useState } from 'react';
import classNames from 'classnames';
import { CalendarRange, ChevronDown } from 'lucide-react';
import { EmptyState, IconPod, ProgressBar, StatusPill } from '@/components/design';
import { SavingsCollapsibleSection } from './savings-section-header';
import { savingsItemIcon } from './savings-item-icon';
import {
  buildMovementsByAccount,
  computeAnnualSetAside,
} from '@/calculations/savings-insights';
import { formatDate, formatHUF } from '@/utils';
import type { SavingsAccount } from '@/types';

const MONTH_NAMES = [
  'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];

type SavingsAnnualPanelProps = {
  accounts: SavingsAccount[];
  exchangeRates: Record<string, number>;
  year: number;
};

/**
 * Éves félretétel + egységes mozgások: monthly deposited/withdrawn/net
 * with every withdrawal reason, then each account/goal as a sub-envelope
 * with its newest-first movements — same shape as elsewhere in the app.
 * Accounts switched off from the summary (e.g. business) are excluded.
 */
export function SavingsAnnualPanel({
  accounts,
  exchangeRates,
  year,
}: SavingsAnnualPanelProps) {
  const annual = useMemo(
    () => computeAnnualSetAside(accounts, year, exchangeRates),
    [accounts, year, exchangeRates],
  );
  const groups = useMemo(
    () => buildMovementsByAccount(accounts, year, exchangeRates),
    [accounts, year, exchangeRates],
  );
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(new Set());
  const maxAbsNet = Math.max(1, ...groups.map((g) => Math.abs(g.netHuf)));
  const hasMovements = groups.length > 0;

  const toggle = (id: number) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <SavingsCollapsibleSection
      icon={CalendarRange}
      title={`Éves félretétel · ${year}`}
      description={hasMovements ? 'havi bontás' : 'nincs mozgás'}
      totalLabel={hasMovements ? `nettó ${formatHUF(annual.totalNetHuf)}` : undefined}
    >
      <p className="text-[13px] text-[#6E6A82]">
        Havonta mennyi ment félre és mennyi jött ki, kivételnél az okkal együtt.
      </p>
      {hasMovements ? (
        <dl className="flex flex-col divide-y divide-[#E6E3F2] rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4">
          {[
            { label: 'Elrakva összesen', value: formatHUF(annual.totalDepositedHuf), emphasis: false },
            { label: 'Kivéve összesen', value: formatHUF(annual.totalWithdrawnHuf), emphasis: false },
            { label: 'Nettó félretétel', value: formatHUF(annual.totalNetHuf), emphasis: true },
          ].map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <dt className="min-w-0 text-[13px] leading-snug text-[#6E6A82]">{row.label}</dt>
              <dd className={row.emphasis ? 'shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#211D33]' : 'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#211D33]'}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {!hasMovements ? (
        <EmptyState
          icon={CalendarRange}
          title={`Nincs rögzített mozgás ${year}-ben`}
          description="A számlák és célok „Mozgások” gombjával rögzített befizetések és kivételek jelennek meg itt havonta."
        />
      ) : (
        <div className="flex flex-col gap-5 rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4">
          <ul className="flex flex-col divide-y divide-[#E6E3F2]">
            {[...annual.months].reverse().map((month) => (
              <li key={month.month} className="py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]">
                  <span className="font-bold text-[#211D33]">
                    {MONTH_NAMES[month.month - 1]}
                  </span>
                  <span className="tabular-nums text-[#6E6A82]">
                    elrakva {formatHUF(month.depositedHuf)} · kivéve{' '}
                    {formatHUF(month.withdrawnHuf)} ·{' '}
                    <span
                      className={
                        month.netHuf >= 0
                          ? 'font-bold text-[#211D33]'
                          : 'font-bold text-[#DE3B4B]'
                      }
                    >
                      nettó {formatHUF(month.netHuf)}
                    </span>
                  </span>
                </div>
                {month.withdrawals.length > 0 ? (
                  <ul className="mt-1 flex flex-col gap-0.5 pl-3">
                    {month.withdrawals.map((w) => (
                      <li key={w.id} className="text-xs text-[#6E6A82]">
                        {formatDate(w.date)} · {w.accountName} · {w.reason} · −
                        {formatHUF(w.amountHuf)}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
              Mozgások számlánként · dátum szerint
            </p>
            <div className="flex flex-col gap-2">
              {groups.map((group) => {
                const open = openIds.has(group.accountId);
                return (
                  <div
                    key={group.accountId}
                    className="rounded-[10px] border border-[#E6E3F2] bg-[#FCFBFF] p-4 max-sm:rounded-none max-sm:border-0 max-sm:border-b max-sm:bg-transparent max-sm:px-1 max-sm:py-2.5"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggle(group.accountId)}
                      className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-left"
                    >
                      <span className="inline-flex min-w-0 flex-1 flex-wrap items-center gap-2.5 text-sm font-bold text-[#211D33]">
                        <IconPod
                          icon={savingsItemIcon(group.accountName, group.accountType).icon}
                          tone={savingsItemIcon(group.accountName, group.accountType).tone}
                        />
                        <ChevronDown
                          size={14}
                          aria-hidden
                          className={classNames(
                            'shrink-0 text-[#5748D6] transition-transform',
                            open && 'rotate-180',
                          )}
                        />
                        <span className="min-w-0 break-words">{group.accountName}</span>
                        <span className="shrink-0 font-normal text-[#6E6A82]">
                          {group.owner} · {group.entryCount} mozgás
                        </span>
                      </span>
                      <span
                        className={classNames(
                          'shrink-0 whitespace-nowrap text-sm font-bold tabular-nums',
                          group.netHuf >= 0 ? 'text-[#211D33]' : 'text-[#DE3B4B]',
                        )}
                      >
                        {group.netHuf >= 0 ? '+' : '−'}
                        {formatHUF(Math.abs(group.netHuf))}
                      </span>
                    </button>
                    {open ? (
                      <div className="mt-2">
                        <ProgressBar
                          value={Math.abs(group.netHuf)}
                          max={maxAbsNet}
                          size="md"
                          tone="primary"
                        />
                      </div>
                    ) : null}
                    {open ? (
                      <ul className="mt-2.5 flex flex-col divide-y divide-[#E6E3F2] border-t border-dashed border-[#E6E3F2] pt-1">
                        {group.entries.map((entry) => (
                          <li
                            key={entry.id}
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 py-2 text-[13px] sm:grid-cols-[minmax(84px,auto)_minmax(0,1fr)_auto_auto]"
                          >
                            <span className="col-span-2 justify-self-start whitespace-nowrap rounded-[11px] border border-[#E6E3F2] bg-[#FAF9FF] px-1.5 py-1 text-center text-xs font-bold tabular-nums text-[#211D33] sm:col-span-1">
                              {formatDate(entry.date)}
                            </span>
                            <span className="min-w-0 flex-1 break-words font-medium text-[#211D33]">
                              {entry.reason}
                            </span>
                            <span className="hidden sm:inline-flex"><StatusPill status={entry.amountHuf >= 0 ? 'success' : 'danger'}>
                              {entry.amountHuf >= 0 ? 'Befizetés' : 'Kivétel'}
                            </StatusPill></span>
                            <span
                              className={classNames(
                                'shrink-0 whitespace-nowrap font-bold tabular-nums',
                                entry.amountHuf >= 0
                                  ? 'text-[#177A4C]'
                                  : 'text-[#DE3B4B]',
                              )}
                            >
                              {entry.amountHuf >= 0 ? '+' : '−'}
                              {formatHUF(Math.abs(entry.amountHuf))}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <p className="text-[13px] leading-relaxed text-[#6E6A82]">
        {annual.missingFxCurrencies.length > 0
          ? `Árfolyam nélkül kihagyva: ${annual.missingFxCurrencies.join(', ')}. Az összesítőbe nem számító számlák (pl. vállalkozás) nem szerepelnek itt.`
          : 'Az összesítőbe nem számító számlák (pl. vállalkozás) nem szerepelnek itt.'}
      </p>
    </SavingsCollapsibleSection>
  );
}
