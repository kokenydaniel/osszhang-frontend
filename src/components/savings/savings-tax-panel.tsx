'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, HeartPulse, Landmark, LineChart, type LucideIcon } from 'lucide-react';
import { EmptyState, IconPod, InsightPanel, ProgressBar, StatusPill, type IconPodTone } from '@/components/design';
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
 * accounts can be tagged right here.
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
    <InsightPanel
      title={`Adóoptimalizálás · ${year}`}
      description="A befizetések 20%-a jár vissza az SZJA-ból, fajtánként és összesen is plafonnal."
      icon={Landmark}
      badge={
        result.hasAnyAccount ? (
          <StatusPill status="primary">
            Várható visszatérítés: {formatHUF(result.totalRefundHuf)}
          </StatusPill>
        ) : undefined
      }
      footer={
        <span className="inline-flex items-start gap-1.5">
          <CalendarClock size={13} className="mt-0.5 shrink-0 text-[#125E9F]" aria-hidden />
          Csak a {year}. december 31-ig befizetett összeg számít bele az idei
          visszatérítésbe. A szám a rögzített befizetésekből készül; a kivételek nem
          csökkentik. A visszatérítés a pénztári/számlás egyenlegre érkezik, nem
          készpénzben.
        </span>
      }
    >
      {!result.hasAnyAccount ? (
        <EmptyState
          icon={Landmark}
          title="Nincs adókedvezményes számla jelölve"
          description="Ha van önkéntes nyugdíjpénztárad, egészségpénztárad vagy NYESZ számlád, jelöld meg lent a számláid közül — onnantól a rögzített befizetésekből számolunk."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {result.rows.map((row) => (
            <div key={row.rule.kind} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <IconPod icon={KIND_ICONS[row.rule.kind].icon} tone={KIND_ICONS[row.rule.kind].tone} />
                  <span className="text-sm font-bold text-[#13233B]">{row.rule.label}</span>
                  {row.accountNames.length > 0 ? (
                    row.isMaxedOut ? (
                      <StatusPill status="success">Maximum elérve</StatusPill>
                    ) : (
                      <StatusPill status="warning">Még {formatHUF(row.remainingToMaxHuf)} fér bele</StatusPill>
                    )
                  ) : null}
                </span>
                {row.accountNames.length > 0 ? (
                  <p className="text-sm font-bold tabular-nums text-[#13233B] [overflow-wrap:anywhere]">
                    {formatHUF(row.paidThisYearHuf)}
                    <span className="font-normal text-[#5A6B84]">
                      {' '}
                      / {formatHUF(row.rule.contributionCapHuf)} befizetve
                    </span>
                  </p>
                ) : (
                  <StatusPill status="neutral">Nincs ilyen számla jelölve</StatusPill>
                )}
              </div>
              {row.accountNames.length > 0 ? (
                <>
                  <ProgressBar
                    value={row.paidThisYearHuf}
                    max={row.rule.contributionCapHuf}
                    size="md"
                    tone="thresholds"
                  />
                  <p className="text-[13px] text-[#5A6B84]">
                    {row.accountNames.join(' · ')} · {row.paymentCount} befizetés idén ·
                    visszatérítés eddig{' '}
                    <span className="font-bold text-[#13233B]">
                      {formatHUF(row.refundHuf)}
                    </span>{' '}
                    (plafon {formatHUF(row.rule.refundCapHuf)})
                    {row.isMaxedOut
                      ? ' · a maximumot elérted'
                      : ` · még ${formatHUF(row.remainingToMaxHuf)} befizetéssel +${formatHUF(row.extraRefundHuf)} visszatérítés jár`}
                  </p>
                </>
              ) : null}
            </div>
          ))}
          {result.combinedCapApplied ? (
            <p className="text-[13px] text-[#5A6B84]">
              A három fajta együttes plafonja {formatHUF(result.combinedCapHuf)}: a
              fajtánkénti összegek ({formatHUF(result.refundBeforeCombinedCapHuf)}) e
              fölé mennének, ezért a várható visszatérítés{' '}
              {formatHUF(result.totalRefundHuf)}.
            </p>
          ) : null}
          {result.missingFxCurrencies.length > 0 ? (
            <p className="text-[13px] text-[#5A6B84]">
              Árfolyam nélkül kihagyva: {result.missingFxCurrencies.join(', ')}.
            </p>
          ) : null}
        </div>
      )}

      {!isReader && accounts.length > 0 ? (
        <details className="rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] px-4 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-[13px] font-bold text-[#13233B]">
            Számlák jelölése adókedvezményesnek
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
                  <span className="min-w-0 font-medium text-[#13233B]">
                    {account.institution}
                    <span className="text-[#5A6B84]"> · {account.owner}</span>
                    {detected ? (
                      <span className="block text-xs text-[#5A6B84]">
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
            {error ? <p className="text-[13px] font-medium text-[#B42332]">{error}</p> : null}
          </div>
        </details>
      ) : null}
    </InsightPanel>
  );
}
