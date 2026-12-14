'use client';

import { useState, type ReactNode } from 'react';
import { HeroCard, InsightBanner, SegmentedBar } from '@/components/design';
import { PageCollapsibleSection } from '@/components/design/page-collapsible-section';
import { Button } from '@/components/ui/button';
import { formatHUF } from '@/utils';
import type { AiMeta, AiTravelPlan } from '@/types/ai';
import type { TravelFormInput } from '@/types/travel';
import { travelCostBreakdownEntries } from '@/calculations/travel';
import { useTravelCostAdjustments } from '@/hooks/useTravelCostAdjustments';
import { downloadTravelPlanPdf } from '@/helpers/travel-export';
import { AlertTriangle, Download, Loader2, PiggyBank, Wallet } from 'lucide-react';
import { TravelTransportPanel } from './travel-transport-panel';
import { TravelFinancialPanel } from './travel-financial-panel';
import { TravelComparisonPanel } from './travel-comparison-panel';
import { TravelCostChart } from './travel-cost-chart';
import { TravelCostEditor } from './travel-cost-editor';
import { TravelDayItinerary } from './travel-day-itinerary';

interface TravelResultProps {
  plan: AiTravelPlan;
  formValues: TravelFormInput;
  targetDate?: string | null;
  meta?: AiMeta | null;
  canSaveGoal: boolean;
  isSavingGoal: boolean;
  onSaveAsGoal: () => void;
  onPlanChange: (plan: AiTravelPlan) => void;
}

const COST_LABELS: Record<string, string> = {
  transport: 'Közlekedés',
  accommodation: 'Szállás',
  food: 'Étel & ital',
  activities: 'Programok',
  insurance: 'Utazásbiztosítás',
  miscellaneous: 'Egyéb / puffer',
};

function TravelResultSection({
  title,
  badge,
  description,
  children,
}: {
  title: string;
  badge?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="px-3.5 py-3 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {badge ? (
            <span className="text-xs font-semibold uppercase tracking-wide text-foreground/75 bg-muted px-2 py-0.5 rounded-full tabular-nums">
              {badge}
            </span>
          ) : null}
        </div>
        {description ? <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p> : null}
      </div>
      <div className="border-t border-border px-3.5 py-3 sm:px-4 space-y-3">{children}</div>
    </section>
  );
}

export function TravelResult({
  plan,
  formValues,
  targetDate,
  meta,
  canSaveGoal,
  isSavingGoal,
  onSaveAsGoal,
  onPlanChange,
}: TravelResultProps) {
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const {
    lineItems,
    adjustedPlan,
    costSummary,
    setItemStatus,
    setItemAmount,
    setItemLabel,
    setItemSplit,
    removeItem,
    addItem,
  } = useTravelCostAdjustments({ plan, targetDate, onPlanChange });

  const breakdownEntries = travelCostBreakdownEntries(adjustedPlan.cost_breakdown);
  const remaining = adjustedPlan.remaining_to_pay_huf ?? costSummary.remainingToPayHuf;

  const handlePdfDownload = async () => {
    setIsDownloadingPdf(true);
    try {
      const ok = await downloadTravelPlanPdf(adjustedPlan, formValues, meta);
      if (!ok) {
        window.alert('A PDF letöltése nem sikerült. Próbáld újra később.');
      }
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {meta?.fallback_used ? (
        <InsightBanner tone="warning" icon={AlertTriangle} title="AI helyett szabályalapú terv">
          A mesterséges intelligencia most nem elérhető — a rendszer reális minimum költségekből készített tervet.
          {meta.failure_reason ? ` (${meta.failure_reason})` : null}
        </InsightBanner>
      ) : null}

      {plan.warning ? (
        <InsightBanner tone="warning" icon={AlertTriangle} title="Költségkeret figyelmeztetés">
          {plan.warning}
        </InsightBanner>
      ) : null}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground break-words">{adjustedPlan.destination}</h2>
          {adjustedPlan.summary ? (
            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{adjustedPlan.summary}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0 w-full sm:w-auto">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 flex-1 gap-2 px-4 sm:min-h-8 sm:flex-none"
            onClick={() => void handlePdfDownload()}
            disabled={isDownloadingPdf}
          >
            {isDownloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            PDF letöltés
          </Button>
          {canSaveGoal ? (
            <Button type="button" variant="outline" onClick={onSaveAsGoal} disabled={isSavingGoal} className="min-h-11 flex-1 gap-2 px-4 sm:flex-none">
              {isSavingGoal ? <Loader2 size={16} className="animate-spin" /> : <PiggyBank size={16} />}
              Megtakarítási cél
            </Button>
          ) : null}
        </div>
      </div>

      <HeroCard
        label="A mi költségünk"
        value={formatHUF(adjustedPlan.total_estimated_cost)}
        icon={Wallet}
        hint={
          costSummary.hasSplitItems
            ? `Teljes költség: ${formatHUF(costSummary.totalFullHuf)}`
            : remaining !== adjustedPlan.total_estimated_cost
              ? `Hátralévő: ${formatHUF(remaining)}`
              : undefined
        }
        stats={[
          { label: 'Napok', value: String(adjustedPlan.duration_days) },
          { label: 'Költségkeret', value: formatHUF(adjustedPlan.total_budget) },
          {
            label: 'Hátralévő / nap',
            value: formatHUF(remaining / Math.max(1, adjustedPlan.duration_days)),
            hint:
              costSummary.paidTotalHuf > 0
                ? `Kifizetve: ${formatHUF(costSummary.paidTotalHuf)}`
                : undefined,
          },
        ]}
      />

      <TravelFinancialPanel financialFit={adjustedPlan.financial_fit} />

      <PageCollapsibleSection
        title="Költségek szerkesztése"
        badge={formatHUF(remaining)}
        description="Kifizetve / kizárva / megosztás / új tétel — a Belefér blokk automatikusan frissül"
        defaultOpen={false}
      >
        <TravelCostEditor
          lineItems={lineItems}
          summary={costSummary}
          onStatusChange={setItemStatus}
          onAmountChange={setItemAmount}
          onLabelChange={setItemLabel}
          onSplitChange={setItemSplit}
          onRemove={removeItem}
          onAdd={addItem}
        />
      </PageCollapsibleSection>

      {adjustedPlan.transport_detail ? (
        <TravelTransportPanel detail={adjustedPlan.transport_detail} />
      ) : null}

      {adjustedPlan.comparison ? (
        <TravelComparisonPanel comparison={adjustedPlan.comparison} />
      ) : null}

      <TravelResultSection title="Költségbontás és megoszlás" badge={formatHUF(adjustedPlan.total_estimated_cost)}>
        <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-2">
          <SegmentedBar
            ariaLabel="Költségbontás kategóriánként"
            segments={breakdownEntries
              .filter(([, amount]) => amount > 0)
              .map(([key, amount]) => ({
                label: COST_LABELS[key] ?? key,
                value: amount,
                valueLabel: formatHUF(amount),
                hint: `${
                  adjustedPlan.total_estimated_cost > 0
                    ? ((amount / adjustedPlan.total_estimated_cost) * 100).toLocaleString('hu-HU', {
                        maximumFractionDigits: 1,
                      })
                    : 0
                }%`,
              }))}
          />
          <TravelCostChart breakdown={adjustedPlan.cost_breakdown} total={adjustedPlan.total_estimated_cost} />
        </div>
      </TravelResultSection>

      <TravelResultSection title="Napi program" badge={`${adjustedPlan.duration_days} nap`}>
        <TravelDayItinerary days={adjustedPlan.daily_itinerary} />
      </TravelResultSection>
    </div>
  );
}
