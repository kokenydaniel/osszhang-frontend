'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, ChevronDown, HeartPulse, Landmark, LineChart, type LucideIcon } from 'lucide-react';
import { IconPod, ProgressBar, StatusPill, type IconPodTone } from '@/components/design';
import {
  computeTaxOptimization,
  detectTaxAdvantageKind,
  type SavingsAccountWithTaxTag,
  type TaxAdvantageKind,
} from '@/calculations/savings-insights';
import { TAX_ADVANTAGE_RULES } from '@/config/finance-insights';
import { savingsClient } from '@/lib/api-client';
import { formatHUF } from '@/utils';
import { NativeSelect } from '@/components/ui/native-select';
import { SavingsEmptyRow, SavingsSection } from './savings-section-header';

type SavingsTaxPanelProps = {
  accounts: SavingsAccountWithTaxTag[];
  exchangeRates: Record<string, number>;
  isReader: boolean;
  /** Reload savings after a tag change. */
  onChanged: () => void;
};

const KIND_ICONS: Record<TaxAdvantageKind, { icon: LucideIcon; tone: IconPodTone }> = {
  voluntary_pension: { icon: Landmark, tone: 'primary' },
  health_fund: { icon: HeartPulse, tone: 'danger' },
  nyesz: { icon: LineChart, tone: 'info' },
};

/**
 * Adóoptimalizálás: this year's recorded deposits on tax-advantaged
 * accounts vs the 20% SZJA refund caps. Real movements only — an
 * account with no recorded deposit shows 0 Ft paid, and untagged
 * accounts can be tagged right here. Only kinds with a tagged account
 * get a row; with none tagged the panel is a one-line reminder.
 */
export function SavingsTaxPanel({
  accounts,
  exchangeRates,
  isReader,
  onChanged,
}: SavingsTaxPanelProps) {
  const year = new Date().getFullYear();
  const result = useMemo(
    () => computeTaxOptimization(accounts, year, exchangeRates),
    [accounts, year, exchangeRates],
  );
  const [savingId, setSavingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const taggedRows = result.rows.filter((row) => row.accountNames.length > 0);

  const tagAccount = async (accountId: number, value: string) => {
    setSavingId(accountId);
    setError(null);
    try {
      const res = await savingsClient.setTaxAdvantageType(
        accountId,
        value === '' ? null : (value as TaxAdvantageKind),
      );
      if (!res) throw new Error();
      onChanged();
    } catch {
      setError('A jelölés mentése nem sikerült.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <SavingsSection
      icon={Landmark}
      title={`Adóoptimalizálás · ${year}`}
      description="Befizetés 20%-a visszajár, fajtánként és összesen is plafonnal."
      headerAction={
        result.hasAnyAccount ? (
          <StatusPill status="success">
            Visszajár: {formatHUF(result.totalRefundHuf)}
          </StatusPill>
        ) : undefined
      }
    >
      {!result.hasAnyAccount ? (
        <SavingsEmptyRow>
          Nincs adókedvezményes számla jelölve. Ha van önkéntes nyugdíjpénztárad,
          egészségpénztárad vagy NYESZ számlád, jelöld meg lent — onnantól a rögzített
          befizetésekből számolunk.
        </SavingsEmptyRow>
      ) : (
        <div>
          {taggedRows.map((row) => (
            <article
              key={row.rule.kind}
              className="flex min-w-0 items-center gap-3 border-t border-[#DCE6F2] py-2.5 first:border-t-0 max-sm:gap-2.5"
            >
              <IconPod icon={KIND_ICONS[row.rule.kind].icon} tone={KIND_ICONS[row.rule.kind].tone} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="min-w-0 truncate text-[15px] font-extrabold leading-tight text-[#13233A]">
                    {row.rule.label}
                  </h3>
                  {row.isMaxedOut ? (
                    <StatusPill status="success">Maximum elérve</StatusPill>
                  ) : (
                    <StatusPill status="warning">
                      Még {formatHUF(row.remainingToMaxHuf)} fér bele
                    </StatusPill>
                  )}
                </div>
                <ProgressBar
                  value={row.paidThisYearHuf}
                  max={row.rule.contributionCapHuf}
                  size="sm"
                  tone="goal"
                  ariaLabel={`${row.rule.label}: ${formatHUF(row.paidThisYearHuf)} befizetve a ${formatHUF(row.rule.contributionCapHuf)} maximumból`}
                  className="mt-2"
                />
                <p className="mt-1.5 text-[12.5px] leading-snug text-[#64748B]">
                  {row.accountNames.join(' · ')} · {row.paymentCount} befizetés idén ·
                  visszatérítés eddig{' '}
                  <b className="tabular-nums text-[#13233A]">{formatHUF(row.refundHuf)}</b>{' '}
                  (plafon {formatHUF(row.rule.refundCapHuf)})
                  {row.isMaxedOut
                    ? ' · a maximumot elérted'
                    : ` · még ${formatHUF(row.remainingToMaxHuf)} befizetéssel +${formatHUF(row.extraRefundHuf)} visszatérítés jár`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <b className="block whitespace-nowrap text-base font-extrabold tabular-nums text-[#0B3D6E] max-sm:text-[15px]">
                  {formatHUF(row.paidThisYearHuf)}
                </b>
                <span className="mt-0.5 block whitespace-nowrap text-[12.5px] tabular-nums text-[#64748B]">
                  / {formatHUF(row.rule.contributionCapHuf)}
                </span>
              </div>
            </article>
          ))}
          {result.combinedCapApplied ? (
            <p className="border-t border-[#DCE6F2] py-2.5 text-[13px] leading-relaxed text-[#64748B]">
              A három fajta együttes plafonja {formatHUF(result.combinedCapHuf)}: a
              fajtánkénti összegek ({formatHUF(result.refundBeforeCombinedCapHuf)}) e fölé
              mennének, ezért a várható visszatérítés {formatHUF(result.totalRefundHuf)}.
            </p>
          ) : null}
          {result.missingFxCurrencies.length > 0 ? (
            <p className="py-1 text-[13px] text-[#64748B]">
              Árfolyam nélkül kihagyva: {result.missingFxCurrencies.join(', ')}.
            </p>
          ) : null}
        </div>
      )}

      {!isReader && accounts.length > 0 ? (
        <details className="group mt-1 border-t border-[#DCE6F2] pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-extrabold text-[#0B3D6E] [&::-webkit-details-marker]:hidden">
            Számlák jelölése adókedvezményesnek
            <ChevronDown
              size={16}
              aria-hidden
              className="shrink-0 text-[#64748B] transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="flex flex-col gap-2 pb-2">
            {accounts.map((account) => {
              const tagged = account.taxAdvantageType ?? account.tax_advantage_type ?? '';
              const detected = tagged ? null : detectTaxAdvantageKind(account);
              return (
                <label
                  key={account.id}
                  className="flex flex-col gap-2 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                >
                  <span className="min-w-0 font-medium text-[#13233A]">
                    {account.institution}
                    <span className="text-[#64748B]"> · {account.owner}</span>
                    {detected ? (
                      <span className="block text-xs text-[#64748B]">
                        Név alapján felismerve:{' '}
                        {TAX_ADVANTAGE_RULES.find((r) => r.kind === detected)?.label}
                      </span>
                    ) : null}
                  </span>
                  <NativeSelect
                    wrapperClassName="w-full min-w-0 sm:w-auto sm:min-w-44"
                    className="text-xs"
                    value={tagged}
                    disabled={savingId === account.id}
                    onChange={(e) => void tagAccount(account.id, e.target.value)}
                    aria-label={`${account.institution} adókedvezmény fajtája`}
                  >
                    <option value="">Nem adókedvezményes</option>
                    {TAX_ADVANTAGE_RULES.map((rule) => (
                      <option key={rule.kind} value={rule.kind}>
                        {rule.label}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              );
            })}
            {error ? <p className="text-[13px] font-medium text-[#C62828]">{error}</p> : null}
          </div>
        </details>
      ) : null}

      <p className="mt-2 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-[#64748B]">
        <CalendarClock size={13} className="mt-0.5 shrink-0 text-[#1673C4]" aria-hidden />
        Csak a {year}. december 31-ig befizetett összeg számít bele az idei visszatérítésbe. A
        szám a rögzített befizetésekből készül; a kivételek nem csökkentik. A visszatérítés a
        pénztári/számlás egyenlegre érkezik, nem készpénzben.
      </p>
    </SavingsSection>
  );
}
