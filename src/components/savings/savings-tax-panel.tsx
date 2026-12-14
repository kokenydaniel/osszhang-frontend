'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Landmark } from 'lucide-react';
import { EmptyState, InsightPanel, ProgressBar, StatusPill } from '@/components/design';
import {
  computeTaxOptimization,
  detectTaxAdvantageKind,
  type SavingsAccountWithTaxTag,
  type TaxAdvantageKind,
} from '@/calculations/savings-insights';
import { TAX_ADVANTAGE_RULES } from '@/config/finance-insights';
import { savingsClient } from '@/lib/api-client';
import { formatHUF } from '@/utils';

type SavingsTaxPanelProps = {
  accounts: SavingsAccountWithTaxTag[];
  exchangeRates: Record<string, number>;
  isReader: boolean;
  /** Reload savings after a tag change. */
  onChanged: () => void;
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
          <StatusPill status="primary" size="xs">
            Várható visszatérítés: {formatHUF(result.totalRefundHuf)}
          </StatusPill>
        ) : undefined
      }
      footer={
        <span className="inline-flex items-start gap-1.5">
          <CalendarClock size={13} className="mt-0.5 shrink-0 text-primary" aria-hidden />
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
            <div key={row.rule.kind} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="text-sm font-medium text-foreground">{row.rule.label}</p>
                {row.accountNames.length > 0 ? (
                  <p className="text-sm font-semibold tabular-nums text-foreground">
                    {formatHUF(row.paidThisYearHuf)}
                    <span className="font-normal text-muted-foreground">
                      {' '}
                      / {formatHUF(row.rule.contributionCapHuf)} befizetve
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">Nincs ilyen számla jelölve</p>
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
                  <p className="text-xs text-muted-foreground">
                    {row.accountNames.join(' · ')} · {row.paymentCount} befizetés idén ·
                    visszatérítés eddig{' '}
                    <span className="font-semibold text-foreground">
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
            <p className="text-xs text-muted-foreground">
              A három fajta együttes plafonja {formatHUF(result.combinedCapHuf)}: a
              fajtánkénti összegek ({formatHUF(result.refundBeforeCombinedCapHuf)}) e
              fölé mennének, ezért a várható visszatérítés{' '}
              {formatHUF(result.totalRefundHuf)}.
            </p>
          ) : null}
          {result.missingFxCurrencies.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Árfolyam nélkül kihagyva: {result.missingFxCurrencies.join(', ')}.
            </p>
          ) : null}
        </div>
      )}

      {!isReader && accounts.length > 0 ? (
        <details className="rounded-lg border border-border bg-muted/20 px-3 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-foreground">
            Számlák jelölése adókedvezményesnek
          </summary>
          <div className="flex flex-col gap-2 pb-2">
            {accounts.map((account) => {
              const tagged = account.taxAdvantageType ?? account.tax_advantage_type ?? '';
              const detected = tagged ? null : detectTaxAdvantageKind(account);
              return (
                <label
                  key={account.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="min-w-0 text-foreground">
                    {account.institution}
                    <span className="text-muted-foreground"> · {account.owner}</span>
                    {detected ? (
                      <span className="block text-[0.65rem] text-muted-foreground">
                        Név alapján felismerve:{' '}
                        {TAX_ADVANTAGE_RULES.find((r) => r.kind === detected)?.label}
                      </span>
                    ) : null}
                  </span>
                  <select
                    className="min-h-11 rounded-md border border-border bg-card px-2 text-xs text-foreground sm:min-h-9"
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
                  </select>
                </label>
              );
            })}
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
          </div>
        </details>
      ) : null}
    </InsightPanel>
  );
}
