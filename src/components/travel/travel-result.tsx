'use client';

import { useState } from 'react';
import {
  HeroCard,
  IconPod,
  InsightBanner,
  MetricStrip,
  ProgressBar,
  SegmentedBar,
  StatusPill,
} from '@/components/design';
import { DisclosureSection } from './travel-disclosure';
import { Button } from '@/components/ui/button';
import { formatHUF } from '@/utils';
import { frameRemainingStat, frameRemainingText } from '@/utils/frame-label';
import type { AiMeta, AiTravelPlan } from '@/types/ai';
import type { TravelFormInput } from '@/types/travel';
import { travelCostBreakdownEntries } from '@/calculations/travel';
import { useTravelCostAdjustments } from '@/hooks/useTravelCostAdjustments';
import { downloadTravelPlanPdf } from '@/helpers/travel-export';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle,
  Clock,
  Download,
  Loader2,
  PiggyBank,
  PieChart,
  Wallet,
} from 'lucide-react';
import { TravelTransportPanel } from './travel-transport-panel';
import { TravelFinancialPanel } from './travel-financial-panel';
import { TravelComparisonPanel } from './travel-comparison-panel';
import { TravelCostChart } from './travel-cost-chart';
import { TravelCostEditor } from './travel-cost-editor';
import { TravelDayItinerary } from './travel-day-itinerary';
import { costCategoryVisual } from './travel-visual';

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

  const breakdownEntries = travelCostBreakdownEntries(adjustedPlan.cost_breakdown).filter(
    ([, amount]) => amount > 0,
  );
  const remaining = adjustedPlan.remaining_to_pay_huf ?? costSummary.remainingToPayHuf;
  const paid = costSummary.paidTotalHuf;
  const budgetLeft = adjustedPlan.total_budget - adjustedPlan.total_estimated_cost;
  const hasSidebar = Boolean(
    adjustedPlan.financial_fit || adjustedPlan.transport_detail || adjustedPlan.comparison,
  );
  const paidShare =
    adjustedPlan.total_estimated_cost > 0
      ? Math.min(100, (paid / adjustedPlan.total_estimated_cost) * 100)
      : 0;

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
          A mesterséges intelligencia most nem elérhető — a rendszer reális minimum költségekből
          készített tervet.
          {meta.failure_reason ? ` (${meta.failure_reason})` : null}
        </InsightBanner>
      ) : null}

      {plan.warning ? (
        <InsightBanner tone="warning" icon={AlertTriangle} title="Költségkeret figyelmeztetés">
          {plan.warning}
        </InsightBanner>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-[17px] font-bold leading-tight text-[#211D33]">
            {adjustedPlan.destination}
          </h2>
          {adjustedPlan.summary ? (
            <p className="mt-1 line-clamp-2 text-sm text-[#6E6A82]">{adjustedPlan.summary}</p>
          ) : null}
        </div>
        <div className="flex w-full shrink-0 flex-wrap gap-2 sm:w-auto">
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
            <Button
              type="button"
              variant="outline"
              onClick={onSaveAsGoal}
              disabled={isSavingGoal}
              className="min-h-11 flex-1 gap-2 px-4 sm:flex-none"
            >
              {isSavingGoal ? <Loader2 size={16} className="animate-spin" /> : <PiggyBank size={16} />}
              Megtakarítási cél
            </Button>
          ) : null}
        </div>
      </div>

      <HeroCard
        className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
        label="A mi költségünk"
        value={formatHUF(adjustedPlan.total_estimated_cost)}
        icon={Wallet}
        hint={
          costSummary.hasSplitItems
            ? `A megosztott tételek ránk eső részével. Teljes költség: ${formatHUF(costSummary.totalFullHuf)}.`
            : 'A terv becsült költsége, a kifizetett tételekkel együtt.'
        }
        stats={[
          { label: 'Költségkeret', value: formatHUF(adjustedPlan.total_budget) },
          {
            ...frameRemainingStat(budgetLeft, formatHUF),
            hint: budgetLeft >= 0 ? 'A kereten belül' : 'A keret felett',
          },
          { label: 'Kifizetve', value: formatHUF(paid) },
          { label: 'Hátralévő', value: formatHUF(remaining), hint: `${adjustedPlan.duration_days} napra` },
        ]}
      >
        <div className="mb-1.5 mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:mt-2 max-sm:h-1.5" aria-hidden>
          <i className="block h-full rounded-full bg-white" style={{ width: `${paidShare}%` }} />
        </div>
        <div className="flex flex-wrap justify-between gap-2.5 text-[13px] max-sm:text-xs">
          <span>Kifizetve eddig: {formatHUF(paid)}</span>
          <span>A mi költségünk: {formatHUF(adjustedPlan.total_estimated_cost)}</span>
        </div>
      </HeroCard>

      <div className="max-sm:hidden">
      <MetricStrip
        columns={4}
        variant="separated"
        gridClassName="grid-cols-2 md:grid-cols-4"
        items={[
          {
            label: 'Költségkeret',
            value: formatHUF(adjustedPlan.total_budget),
            hint: frameRemainingText(budgetLeft, formatHUF),
            icon: Wallet,
            tone: budgetLeft >= 0 ? 'primary' : 'danger',
          },
          {
            label: 'Kifizetve',
            value: formatHUF(paid),
            hint: 'Már rendezett tételek',
            icon: CheckCircle,
            tone: 'success',
          },
          {
            label: 'Hátralévő',
            value: formatHUF(remaining),
            hint: 'Még fizetendő rész',
            icon: Clock,
            tone: remaining > 0 ? 'warning' : 'success',
          },
          {
            label: 'Hátralévő / nap',
            value: formatHUF(remaining / Math.max(1, adjustedPlan.duration_days)),
            hint: `${adjustedPlan.duration_days} napos utazás`,
            icon: CalendarDays,
            tone: 'info',
          },
        ]}
      />
      </div>

      <div
        className={
          hasSidebar ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]' : 'flex flex-col gap-4'
        }
      >
        <div className="flex min-w-0 flex-col gap-4">
          <DisclosureSection
            id="cost-editor"
            title="Költségek szerkesztése"
            statusLabel={remaining > 0 ? 'Hátralévő' : 'Rendezve'}
            statusTone={remaining > 0 ? 'warning' : 'success'}
            summary={formatHUF(remaining)}
            description="Kifizetve / kizárva / megosztás / új tétel — a Belefér blokk automatikusan frissül"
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
          </DisclosureSection>

          <DisclosureSection
            id="cost-breakdown"
            title="Költségbontás és megoszlás"
            description="Kategóriánként, a mi költségünk arányában"
            icon={PieChart}
            tone="info"
            statusLabel={`${breakdownEntries.length} kategória`}
            statusTone="info"
            summary={formatHUF(adjustedPlan.total_estimated_cost)}
          >
            <SegmentedBar
              ariaLabel="Költségbontás kategóriánként"
              segments={breakdownEntries.map(([key, amount]) => ({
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
            <ul className="mt-2 flex flex-col">
              {breakdownEntries.map(([key, amount]) => {
                const visual = costCategoryVisual(key);
                const share =
                  adjustedPlan.total_estimated_cost > 0
                    ? (amount / adjustedPlan.total_estimated_cost) * 100
                    : 0;
                return (
                  <li key={key} className="border-b border-[#E6E3F2] py-2.5 last:border-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                      <IconPod icon={visual.icon} tone={visual.tone} />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#211D33]">
                        {COST_LABELS[key] ?? key}
                      </span>
                      <StatusPill status="neutral">
                        {share.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%
                      </StatusPill>
                      <span className="ml-auto shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-[#211D33]">
                        {formatHUF(amount)}
                      </span>
                    </div>
                    <ProgressBar
                      value={amount}
                      max={adjustedPlan.total_estimated_cost}
                      size="md"
                      tone="primary"
                      className="mt-2"
                    />
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 border-t border-[#E6E3F2] pt-3">
              <TravelCostChart
                breakdown={adjustedPlan.cost_breakdown}
                total={adjustedPlan.total_estimated_cost}
              />
            </div>
          </DisclosureSection>

          <DisclosureSection
            id="daily-itinerary"
            title="Napi program"
            description="Napsorrendben, becsült napi költséggel"
            icon={CalendarDays}
            tone="primary"
            statusLabel={`${adjustedPlan.duration_days} nap`}
            statusTone="primary"
            summary={formatHUF(adjustedPlan.total_estimated_cost)}
          >
            <TravelDayItinerary days={adjustedPlan.daily_itinerary} />
          </DisclosureSection>
        </div>

        {hasSidebar ? (
        <aside className="flex min-w-0 flex-col gap-4">
          <TravelFinancialPanel financialFit={adjustedPlan.financial_fit} />
          {adjustedPlan.transport_detail ? (
            <TravelTransportPanel detail={adjustedPlan.transport_detail} />
          ) : null}
          {adjustedPlan.comparison ? (
            <TravelComparisonPanel comparison={adjustedPlan.comparison} />
          ) : null}
        </aside>
        ) : null}
      </div>
    </div>
  );
}
