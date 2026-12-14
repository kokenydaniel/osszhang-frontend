'use client';

import { useMemo, useState } from 'react';
import classNames from 'classnames';
import { CalendarRange, ChevronDown } from 'lucide-react';
import { EmptyState, InsightPanel, ProgressBar } from '@/components/design';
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
 * with its chronological movements — same shape as elsewhere in the app.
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
    <InsightPanel
      title={`Éves félretétel · ${year}`}
      description="Havonta mennyi ment félre és mennyi jött ki, kivételnél az okkal együtt."
      icon={CalendarRange}
      rows={
        hasMovements
          ? [
              { label: 'Elrakva összesen', value: formatHUF(annual.totalDepositedHuf) },
              { label: 'Kivéve összesen', value: formatHUF(annual.totalWithdrawnHuf) },
              {
                label: 'Nettó félretétel',
                value: formatHUF(annual.totalNetHuf),
                emphasis: true,
              },
            ]
          : undefined
      }
      footer={
        annual.missingFxCurrencies.length > 0
          ? `Árfolyam nélkül kihagyva: ${annual.missingFxCurrencies.join(', ')}. Az összesítőbe nem számító számlák (pl. vállalkozás) nem szerepelnek itt.`
          : 'Az összesítőbe nem számító számlák (pl. vállalkozás) nem szerepelnek itt.'
      }
    >
      {!hasMovements ? (
        <EmptyState
          icon={CalendarRange}
          title={`Nincs rögzített mozgás ${year}-ben`}
          description="A számlák és célok „Mozgások” gombjával rögzített befizetések és kivételek jelennek meg itt havonta."
        />
      ) : (
        <div className="flex flex-col gap-5">
          <ul className="flex flex-col divide-y divide-border">
            {annual.months.map((month) => (
              <li key={month.month} className="py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
                  <span className="font-medium text-foreground">
                    {MONTH_NAMES[month.month - 1]}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    elrakva {formatHUF(month.depositedHuf)} · kivéve{' '}
                    {formatHUF(month.withdrawnHuf)} ·{' '}
                    <span
                      className={
                        month.netHuf >= 0
                          ? 'font-semibold text-foreground'
                          : 'font-semibold text-rose-600'
                      }
                    >
                      nettó {formatHUF(month.netHuf)}
                    </span>
                  </span>
                </div>
                {month.withdrawals.length > 0 ? (
                  <ul className="mt-1 flex flex-col gap-0.5 pl-3">
                    {month.withdrawals.map((w, i) => (
                      <li key={i} className="text-[0.7rem] text-muted-foreground">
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
            <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
              Mozgások számlánként · dátum szerint
            </p>
            <div className="flex flex-col gap-2">
              {groups.map((group) => {
                const open = openIds.has(group.accountId);
                return (
                  <div
                    key={group.accountId}
                    className="rounded-lg border border-border bg-muted/20"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggle(group.accountId)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left"
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                        <ChevronDown
                          size={14}
                          aria-hidden
                          className={classNames(
                            'shrink-0 text-primary transition-transform',
                            open && 'rotate-180',
                          )}
                        />
                        <span className="truncate">{group.accountName}</span>
                        <span className="shrink-0 font-normal text-muted-foreground">
                          {group.owner} · {group.entryCount} mozgás
                        </span>
                      </span>
                      <span
                        className={classNames(
                          'shrink-0 text-xs font-semibold tabular-nums',
                          group.netHuf >= 0 ? 'text-foreground' : 'text-rose-600',
                        )}
                      >
                        {group.netHuf >= 0 ? '+' : '−'}
                        {formatHUF(Math.abs(group.netHuf))}
                      </span>
                    </button>
                    <div className="px-3 pb-2">
                      <ProgressBar
                        value={Math.abs(group.netHuf)}
                        max={maxAbsNet}
                        tone="primary"
                      />
                    </div>
                    {open ? (
                      <ul className="flex flex-col divide-y divide-border border-t border-border px-3 py-1">
                        {group.entries.map((entry) => (
                          <li
                            key={entry.id}
                            className="flex items-baseline justify-between gap-3 py-1.5 text-xs"
                          >
                            <span className="shrink-0 tabular-nums text-muted-foreground">
                              {formatDate(entry.date)}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-foreground">
                              {entry.reason}
                            </span>
                            <span
                              className={classNames(
                                'shrink-0 font-semibold tabular-nums',
                                entry.amountHuf >= 0
                                  ? 'text-emerald-600'
                                  : 'text-rose-600',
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
    </InsightPanel>
  );
}
