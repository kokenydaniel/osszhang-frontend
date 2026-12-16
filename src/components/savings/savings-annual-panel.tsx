'use client';

import { useMemo, useState } from 'react';
import classNames from 'classnames';
import { CalendarRange, ChevronDown } from 'lucide-react';
import { IconPod, ProgressBar, StatusPill } from '@/components/design';
import { SavingsEmptyRow, SavingsSection } from './savings-section-header';
import { savingsItemIcon } from './savings-item-icon';
import {
  buildMovementsByAccount,
  type AnnualSetAside,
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
  annual: AnnualSetAside;
  /** Only then is the excluded-accounts note shown at all. */
  hasExcludedAccounts: boolean;
};

function signedHuf(amount: number): string {
  if (amount > 0) return `+${formatHUF(amount)}`;
  if (amount < 0) return `−${formatHUF(Math.abs(amount))}`;
  return formatHUF(0);
}

/**
 * Éves félretétel: summary first, monthly detail and per-account
 * movements collapsed. Every withdrawal reason is listed, newest
 * month first; switched-off accounts stay out of the figures.
 */
export function SavingsAnnualPanel({
  accounts,
  exchangeRates,
  year,
  annual,
  hasExcludedAccounts,
}: SavingsAnnualPanelProps) {
  const groups = useMemo(
    () => buildMovementsByAccount(accounts, year, exchangeRates),
    [accounts, year, exchangeRates],
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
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
    <SavingsSection
      icon={CalendarRange}
      title={`Éves félretétel · ${year}`}
      description="Havi részlet és minden kivételi ok lenyitásra."
      headerAction={
        hasMovements ? (
          <StatusPill status={annual.totalNetHuf >= 0 ? 'success' : 'danger'}>
            Nettó {signedHuf(annual.totalNetHuf)}
          </StatusPill>
        ) : undefined
      }
    >
      {!hasMovements ? (
        <SavingsEmptyRow>
          Nincs rögzített mozgás {year}-ben. A számlák és célok mozgásaival rögzített
          befizetések és kivételek jelennek meg itt havonta.
        </SavingsEmptyRow>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 border-t border-[#DCE6F2] pt-3 max-sm:gap-2.5 lg:grid-cols-3">
            {[
              { label: 'Elrakva', value: formatHUF(annual.totalDepositedHuf), className: 'text-[#0B3D6E]' },
              { label: 'Kivéve', value: formatHUF(annual.totalWithdrawnHuf), className: 'text-[#0B3D6E]' },
              {
                label: 'Nettó',
                value: signedHuf(annual.totalNetHuf),
                className:
                  annual.totalNetHuf > 0
                    ? 'text-[#15803D]'
                    : annual.totalNetHuf < 0
                      ? 'text-[#C62828]'
                      : 'text-[#0B3D6E]',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className={classNames('min-w-0 rounded-[12px] border border-[#DCE6F2] bg-[#FBFCFE] p-3 max-sm:p-2.5', kpi.label === 'Nettó' && 'max-lg:col-span-2')}
              >
                <p className="text-xs font-extrabold uppercase tracking-[0.04em] text-[#64748B]">
                  {kpi.label}
                </p>
                <p
                  className={classNames(
                    'mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums max-sm:text-[15px]',
                    kpi.className,
                  )}
                >
                  {kpi.value}
                </p>
                {kpi.label === 'Nettó' ? (
                  <p className="mt-0.5 text-[12.5px] leading-snug text-[#64748B] ">
                    {formatHUF(annual.totalDepositedHuf)} − {formatHUF(annual.totalWithdrawnHuf)}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
            className="mt-1 flex min-h-11 w-full items-center justify-between gap-2 border-t border-[#DCE6F2] py-1 text-left text-sm font-extrabold text-[#0B3D6E] focus-visible:outline-3 focus-visible:outline-[#9CC8EE]"
          >
            Havi részletek és kivételi okok
            <ChevronDown
              size={16}
              aria-hidden
              className={classNames(
                'shrink-0 text-[#64748B] transition-transform',
                detailsOpen && 'rotate-180',
              )}
            />
          </button>

          {detailsOpen ? (
            <div className="flex flex-col gap-5">
              <ul>
                {[...annual.months].reverse().map((month) => (
                  <li key={month.month} className="border-t border-[#DCE6F2] py-2 first:border-t-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]">
                      <span className="font-extrabold text-[#13233A]">
                        {MONTH_NAMES[month.month - 1]}
                      </span>
                      <span className="tabular-nums text-[#64748B]">
                        elrakva {formatHUF(month.depositedHuf)} · kivéve{' '}
                        {formatHUF(month.withdrawnHuf)} ·{' '}
                        <span
                          className={
                            month.netHuf > 0
                              ? 'font-extrabold text-[#15803D]'
                              : month.netHuf < 0
                                ? 'font-extrabold text-[#C62828]'
                                : 'font-extrabold text-[#13233A]'
                          }
                        >
                          nettó {signedHuf(month.netHuf)}
                        </span>
                      </span>
                    </div>
                    {month.withdrawals.length > 0 ? (
                      <ul className="mt-1 flex flex-col gap-0.5 pl-4">
                        {month.withdrawals.map((withdrawal) => (
                          <li
                            key={withdrawal.id}
                            className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] text-[#64748B]"
                          >
                            <span className="min-w-0">
                              {withdrawal.reason}
                              <span className="text-[#94A3B8]">
                                {' '}· {withdrawal.accountName} · {formatDate(withdrawal.date)}
                              </span>
                            </span>
                            <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-[#C62828]">
                              −{formatHUF(withdrawal.amountHuf)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div>
                <p className="mb-1 text-xs font-extrabold uppercase tracking-[0.05em] text-[#64748B]">
                  Mozgások számlánként · dátum szerint
                </p>
                <div>
                  {groups.map((group) => {
                    const open = openIds.has(group.accountId);
                    const groupIcon = savingsItemIcon(group.accountName, group.accountType);
                    return (
                      <div
                        key={group.accountId}
                        className="border-t border-[#DCE6F2] py-1 first:border-t-0"
                      >
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => toggle(group.accountId)}
                          className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-[10px] px-1 py-1 text-left transition-colors hover:bg-[#F2F5F9] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] max-sm:gap-2.5"
                        >
                          <IconPod icon={groupIcon.icon} tone={groupIcon.tone} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-extrabold text-[#13233A]" title={group.accountName}>
                              {group.accountName}
                            </span>
                            <span className="mt-0.5 block text-[12.5px] text-[#64748B]">
                              {group.owner} · {group.entryCount} mozgás
                            </span>
                          </span>
                          <span
                            className={classNames(
                              'shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums',
                              group.netHuf > 0
                                ? 'text-[#15803D]'
                                : group.netHuf < 0
                                  ? 'text-[#C62828]'
                                  : 'text-[#13233A]',
                            )}
                          >
                            {signedHuf(group.netHuf)}
                          </span>
                          <ChevronDown
                            size={16}
                            aria-hidden
                            className={classNames(
                              'shrink-0 text-[#64748B] transition-transform',
                              open && 'rotate-180',
                            )}
                          />
                        </button>
                        {open ? (
                          <div className="mb-2 ml-1 sm:ml-[46px]">
                            <ProgressBar
                              value={Math.abs(group.netHuf)}
                              max={maxAbsNet}
                              size="sm"
                              tone="primary"
                              ariaLabel={`${group.accountName} nettó mozgása a legnagyobbhoz képest`}
                            />
                            <ul className="mt-2">
                              {group.entries.map((entry) => (
                                <li
                                  key={entry.id}
                                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 border-t border-dashed border-[#DCE6F2] py-2 text-[13px] first:border-t-0 sm:grid-cols-[minmax(84px,auto)_minmax(0,1fr)_auto_auto]"
                                >
                                  <span className="col-span-2 justify-self-start whitespace-nowrap text-xs font-bold tabular-nums text-[#64748B] sm:col-span-1">
                                    {formatDate(entry.date)}
                                  </span>
                                  <span className="min-w-0 break-words font-medium text-[#13233A]">
                                    {entry.reason}
                                  </span>
                                  <span className="hidden sm:inline-flex">
                                    <StatusPill status={entry.amountHuf >= 0 ? 'success' : 'danger'}>
                                      {entry.amountHuf >= 0 ? 'Befizetés' : 'Kivétel'}
                                    </StatusPill>
                                  </span>
                                  <span
                                    className={classNames(
                                      'shrink-0 whitespace-nowrap font-extrabold tabular-nums',
                                      entry.amountHuf >= 0 ? 'text-[#15803D]' : 'text-[#C62828]',
                                    )}
                                  >
                                    {signedHuf(entry.amountHuf)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </>
      )}

      {annual.missingFxCurrencies.length > 0 || hasExcludedAccounts ? (
        <p className="mt-2 text-[12.5px] leading-relaxed text-[#64748B]">
          {annual.missingFxCurrencies.length > 0
            ? `Árfolyam nélkül kihagyva: ${annual.missingFxCurrencies.join(', ')}. `
            : null}
          {hasExcludedAccounts
            ? 'A nem beszámító számlák mozgásai nem szerepelnek itt.'
            : null}
        </p>
      ) : null}
    </SavingsSection>
  );
}
