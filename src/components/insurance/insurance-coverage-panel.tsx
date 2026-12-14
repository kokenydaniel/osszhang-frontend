'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import {
  EmptyState,
  IconPod,
  InsightBanner,
  ProgressBar,
  StatusPill,
} from '@/components/design';
import { coverageBarClass, policyPresentation } from './insurance-presentation';
import { DisclosureSection } from './insurance-disclosure';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  computeCoverageSummary,
  type InsurancePolicyWithCoverage,
  type PolicyCoverage,
} from '@/calculations/insurance-coverage';
import { isPolicyEffectivelyActive } from '@/calculations/insurance';
import { LIFE_COVER_INCOME_MULTIPLE_BENCHMARK } from '@/config/finance-insights';
import { insuranceClient } from '@/lib/api-client';
import { formatCurrency, formatHUF } from '@/utils';
import type { InsurancePolicy } from '@/types/insurance';

type CoverageFormValues = {
  coverageAmount: string;
  replacementValue: string;
  annualIncome: string;
};

function parseAmount(raw: string): number | null {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function CoverageEntryForm({
  policy,
  row,
  onSaved,
}: {
  policy: InsurancePolicyWithCoverage;
  row: PolicyCoverage;
  onSaved: (policy: InsurancePolicy) => void;
}) {
  const form = useForm<CoverageFormValues>({
    defaultValues: {
      coverageAmount: row.coverageAmount !== null ? String(row.coverageAmount) : '',
      replacementValue: row.replacementValue !== null ? String(row.replacementValue) : '',
      annualIncome: row.annualIncome !== null ? String(row.annualIncome) : '',
    },
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    setSaved(false);
    const res = await insuranceClient.updateCoverage(policy.id, {
      coverageAmount: parseAmount(values.coverageAmount),
      replacementValue: parseAmount(values.replacementValue),
      annualIncome: parseAmount(values.annualIncome),
    });
    if (!res) {
      setError('A mentés nem sikerült.');
      return;
    }
    setSaved(true);
    onSaved(res[1] as InsurancePolicy);
  });

  const field = (
    name: keyof CoverageFormValues,
    label: string,
    placeholder: string,
  ) => (
    <label className="flex w-full min-w-0 flex-1 flex-col gap-1 text-xs font-bold text-[#6E6A82] sm:min-w-[130px]">
      {label} ({policy.currency})
      <Input
        type="number"
        min="0"
        step="any"
        placeholder={placeholder}
        className="h-11 tabular-nums sm:h-9"
        aria-label={`${policy.name}: ${label}`}
        {...form.register(name)}
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {field('coverageAmount', 'Fedezeti összeg', 'pl. 40000000')}
        {field('replacementValue', 'Pótlási érték', 'pl. 55000000')}
        {row.isLifeInvestment
          ? field('annualIncome', 'Éves jövedelem', 'pl. 9600000')
          : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11 w-full px-3 sm:min-h-8 sm:w-auto"
          loading={form.formState.isSubmitting}
          onClick={() => void submit()}
        >
          Fedezet mentése
        </Button>
        {saved ? <span className="text-xs font-bold text-[#177A4C]">Mentve.</span> : null}
        {error ? <span className="text-xs font-bold text-[#B42332]">{error}</span> : null}
      </div>
    </div>
  );
}

type InsuranceCoveragePanelProps = {
  policies: InsurancePolicyWithCoverage[];
  exchangeRates: Record<string, number>;
  canEdit: boolean;
  onSaved: (policy: InsurancePolicy) => void;
};

/**
 * Fedezet: coverage amount vs replacement value per active policy,
 * with the gap called out, life-cover income multiple, and entry
 * fields where figures are missing (never assumed).
 */
export function InsuranceCoveragePanel({
  policies,
  exchangeRates,
  canEdit,
  onSaved,
}: InsuranceCoveragePanelProps) {
  const activePolicies = useMemo(
    () => policies.filter((p) => isPolicyEffectivelyActive(p)),
    [policies],
  );
  const summary = useMemo(
    () => computeCoverageSummary(activePolicies, exchangeRates),
    [activePolicies, exchangeRates],
  );

  return (
    <DisclosureSection
      id="coverage"
      title="Biztosítási fedezet"
      description="A fedezeti összeg a pótlási értékhez képest — hol van rés, ha baj történik."
      icon={ShieldCheck}
      statusLabel={
        summary.totalGapHuf > 0
          ? 'Fedezeti rés'
          : summary.fullyKnownCount > 0
            ? 'Nincs fedezeti rés'
            : `${activePolicies.length} aktív`
      }
      statusTone={summary.totalGapHuf > 0 ? 'warning' : summary.fullyKnownCount > 0 ? 'success' : 'neutral'}
      summary={summary.totalGapHuf > 0 ? formatHUF(summary.totalGapHuf) : undefined}
    >
      {activePolicies.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="Nincs aktív szerződés"
          description="Aktív szerződésnél itt adhatod meg a fedezeti összeget és a pótlási értéket."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {summary.underinsured.length > 0 ? (
            <InsightBanner
              tone="warning"
              icon={AlertTriangle}
              title="Alulbiztosítás a rögzített adatok alapján"
            >
              {summary.underinsured
                .map(
                  (row) =>
                    `${row.name}: ${formatHUF(row.gapHuf ?? 0)} rés (${row.coveragePercent}% fedezet)`,
                )
                .join(' · ')}
              . Kár esetén a biztosító arányosan kevesebbet fizethet.
            </InsightBanner>
          ) : null}

          {summary.rows.map((row) => {
            const policy = activePolicies.find((p) => p.id === row.policyId);
            if (!policy) return null;
            return (
              <div
                key={row.policyId}
                className="flex flex-col gap-2 rounded-[10px] border border-[#E6E3F2] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p className="inline-flex min-w-0 flex-1 items-center gap-2.5 break-words text-sm font-bold text-[#211D33]">
                    <IconPod
                      icon={policyPresentation(policy).icon}
                      tone={row.status === 'underinsured' ? 'warning' : policyPresentation(policy).tone}
                    />
                    {row.name}
                  </p>
                  {row.status === 'underinsured' ? (
                    <StatusPill status="warning" size="xs">
                      Rés: {formatHUF(row.gapHuf ?? 0)}
                    </StatusPill>
                  ) : row.status === 'covered' ? (
                    <StatusPill status="success" size="xs">
                      Fedezve
                    </StatusPill>
                  ) : (
                    <StatusPill status="neutral" size="xs">
                      {row.status === 'missing-coverage'
                        ? 'Fedezeti összeg hiányzik'
                        : 'Pótlási érték hiányzik'}
                    </StatusPill>
                  )}
                </div>

                {row.coverageAmount !== null && row.replacementValue !== null ? (
                  <>
                    <ProgressBar
                      value={row.coverageAmount}
                      max={row.replacementValue}
                      size="md"
                      barClassName={coverageBarClass(row.coveragePercent ?? 0)}
                    />
                    <p className="text-[13px] text-[#6E6A82]">
                      Fedezet {formatCurrency(row.coverageAmount, row.currency)} /
                      pótlási érték {formatCurrency(row.replacementValue, row.currency)}{' '}
                      · {row.coveragePercent}%
                    </p>
                  </>
                ) : (
                  <p className="text-[13px] text-[#6E6A82]">
                    {row.coverageAmount !== null
                      ? `Fedezet: ${formatCurrency(row.coverageAmount, row.currency)}. Add meg a pótlási értéket is, hogy lássuk a rést.`
                      : 'Add meg a kötvény fedezeti összegét és a pótlási értéket — ezek nélkül nem találgatunk.'}
                  </p>
                )}

                {row.isLifeInvestment ? (
                  <p className="text-[13px] text-[#6E6A82]">
                    {row.incomeMultiple !== null
                      ? `Életfedezet: az éves jövedelem ${String(row.incomeMultiple).replace('.', ',')}-szorosa (tájékoztató irányérték: kb. ${LIFE_COVER_INCOME_MULTIPLE_BENCHMARK}-szeres).`
                      : 'Életbiztosításnál az éves jövedelem megadásával látod, hányszorosa a fedezet a jövedelemnek.'}
                  </p>
                ) : null}

                {canEdit ? (
                  <CoverageEntryForm policy={policy} row={row} onSaved={onSaved} />
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-[13px] leading-relaxed text-[#6E6A82]">
        A pótlási érték az, amennyibe ma kerülne pótolni a biztosított dolgot (pl. a
        ház újjáépítése). A fedezeti összeg a kötvényben szereplő biztosítási összeg.
        {summary.missingFxCurrencies.length > 0
          ? ` Árfolyam nélkül kihagyva az összesítésből: ${summary.missingFxCurrencies.join(', ')}.`
          : ''}
      </p>
    </DisclosureSection>
  );
}
