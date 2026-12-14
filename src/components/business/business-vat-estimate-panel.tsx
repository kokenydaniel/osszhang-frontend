'use client';

import { useMemo } from 'react';
import { Receipt } from 'lucide-react';
import { InsightPanel, SegmentedBar, StatusPill } from '@/components/design';
import { REVENUE_BASIS_LABELS, TAX_REGIME_LABELS } from '@/config/business-tax';
import { aiFeatureLabel } from '@/config/ai-features';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { useAuthStore } from '@/stores/useAuthStore';
import { resolveBusinessSettings, type BusinessSettings } from '@/settings/business';
import { businessCalculations } from '@/calculations/business';
import { formatHUF } from '@/utils';
import {
  computeMonthlyTaxRevenue,
  estimatedAamTaxableIncome,
} from '@/utils/business-tax-revenue';
import type { BusinessOrder } from '@/types/business';
import { BusinessCollapsiblePanel } from './business-collapsible-panel';

type Props = {
  year: number;
  month: number;
  orders: BusinessOrder[];
  bizSettings?: BusinessSettings;
  className?: string;
};

export function BusinessVatEstimatePanel({
  year,
  month,
  orders,
  bizSettings: bizSettingsProp,
  className,
}: Props) {
  const user = useAuthStore((s) => s.user);
  const bizSettings = bizSettingsProp ?? resolveBusinessSettings(user?.household ?? null);
  const isAam = bizSettings.tax_regime === 'aam' || bizSettings.default_vat_percent === 0;
  const isVat = bizSettings.tax_regime === 'vat';

  const platformEnabled = isPlatformFeatureEnabled(user, 'enable_ai_vat_estimate');

  const revenue = useMemo(
    () => computeMonthlyTaxRevenue(orders, year, month, bizSettings),
    [orders, year, month, bizSettings],
  );

  const aamEstimates = useMemo(
    () => estimatedAamTaxableIncome(revenue.total, bizSettings),
    [revenue.total, bizSettings],
  );

  if (!platformEnabled) return null;

  const revenueBasisLabel = REVENUE_BASIS_LABELS[revenue.revenueBasis];
  const skipped = revenue.skippedCount;
  const { vatPercent, vatAmount, grossTotal } = businessCalculations.estimateVat(
    revenue.total,
    bizSettings,
  );
  const skippedNote =
    skipped > 0
      ? `${skipped} rendelés kimaradt ebben a hónapban (nincs „számla készült” és nincs érvényes számlasorszám). Ellenőrizd a rendeléslistában a bizonylat jelölést.`
      : undefined;

  if (isAam) {
    const showTaxable =
      aamEstimates.taxable != null && bizSettings.income_tax_method === 'cost_ratio';
    return (
      <BusinessCollapsiblePanel
        id="vat-estimate"
        title="AAM — havi bevétel és jövedelem becslés"
        description={`${TAX_REGIME_LABELS.aam}. Alap: ${revenueBasisLabel}.`}
        icon={Receipt}
        badge={<StatusPill status="info">ÁFA 0 Ft</StatusPill>}
        summary={formatHUF(revenue.total)}
        className={className}
      >
      <InsightPanel
        tone="info"
        icon={Receipt}
        title="AAM — havi bevétel és jövedelem becslés"
        description={`${TAX_REGIME_LABELS.aam}. Alap: ${revenueBasisLabel}.`}
        badge={<StatusPill status="info">ÁFA 0 Ft</StatusPill>}
        rows={[
          {
            label: 'Nettó bevétel',
            value: formatHUF(revenue.total),
            hint:
              revenue.orderCount > 0
                ? `${revenue.orderCount} rendelés`
                : `${year}. ${String(month).padStart(2, '0')}. hónapban nincs bevétel a szűrő szerint`,
            emphasis: true,
          },
          ...(showTaxable
            ? [
                {
                  label: `Elismert költség (${bizSettings.cost_ratio_percent}% költséghányad)`,
                  value: formatHUF(aamEstimates.costShare ?? 0),
                },
                {
                  label: 'Becsült adóköteles jövedelem',
                  value: formatHUF(aamEstimates.taxable ?? 0),
                  emphasis: true,
                },
              ]
            : []),
        ]}
        footer={
          <>
            {skippedNote ? <p>{skippedNote}</p> : null}
            {bizSettings.income_tax_method === 'actual' ? (
              <p>
                Tételes költségelésnél a teljes nettó bevétel lehet az alap — a tényleges költségeket
                külön kövesd.
              </p>
            ) : null}
          </>
        }
      />
      </BusinessCollapsiblePanel>
    );
  }

  if (bizSettings.tax_regime === 'kata') {
    return (
      <BusinessCollapsiblePanel
        id="vat-estimate"
        title="KATA — havi bevétel"
        description={`Rögzített bevétel (${revenueBasisLabel}).`}
        icon={Receipt}
        badge={<StatusPill status="info">ÁFA 0 Ft</StatusPill>}
        summary={formatHUF(revenue.total)}
        className={className}
      >
      <InsightPanel
        tone="info"
        icon={Receipt}
        title="KATA — havi bevétel"
        description={`Rögzített bevétel (${revenueBasisLabel}).`}
        badge={<StatusPill status="info">ÁFA 0 Ft</StatusPill>}
        rows={[
          {
            label: 'Bevétel',
            value: formatHUF(revenue.total),
            hint: revenue.orderCount > 0 ? `${revenue.orderCount} rendelés` : undefined,
            emphasis: true,
          },
        ]}
        footer={skippedNote}
      />
      </BusinessCollapsiblePanel>
    );
  }

  return (
    <BusinessCollapsiblePanel
      id="vat-estimate"
      title={isVat ? aiFeatureLabel('vat_estimate') : 'Havi bevétel'}
      description={`${vatPercent}% ÁFA, ${bizSettings.price_input_mode === 'net' ? 'nettó' : 'bruttó'} árak — ${revenueBasisLabel}.`}
      icon={Receipt}
      badge={<StatusPill status="info">{vatPercent}% ÁFA</StatusPill>}
      summary={formatHUF(vatAmount)}
      className={className}
    >
    <InsightPanel
      tone="info"
      icon={Receipt}
      title={isVat ? aiFeatureLabel('vat_estimate') : 'Havi bevétel'}
      description={`${vatPercent}% ÁFA, ${bizSettings.price_input_mode === 'net' ? 'nettó' : 'bruttó'} árak — ${revenueBasisLabel}.`}
      badge={<StatusPill status="info">{vatPercent}% ÁFA</StatusPill>}
      rows={[
        { label: 'Nettó bevétel', value: formatHUF(revenue.total) },
        { label: 'ÁFA', value: formatHUF(vatAmount) },
        { label: 'Bruttó', value: formatHUF(grossTotal), emphasis: true },
        { label: 'Rendelések', value: revenue.orderCount },
      ]}
      footer={skippedNote}
    >
      <SegmentedBar
        ariaLabel="Nettó bevétel és ÁFA aránya"
        segments={[
          { label: 'Nettó', value: revenue.total, valueLabel: formatHUF(revenue.total) },
          {
            label: 'ÁFA',
            value: vatAmount,
            valueLabel: formatHUF(vatAmount),
            colorClassName: 'bg-[#E8890C]',
          },
        ]}
      />
    </InsightPanel>
    </BusinessCollapsiblePanel>
  );
}
