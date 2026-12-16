'use client';

import type { ReactNode } from 'react';
import { IconPod } from '@/components/design';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { TierGatedAiPanel } from '@/components/subscription/TierGatedAiPanel';
import { useTierFeature } from '@/components/subscription/TierFeatureGate';
import { Button } from '@/components/ui/button';
import { useAiCfoWidget } from '@/hooks/useAiCfoWidget';
import { AiCfoLoadingState } from './ai-cfo-loading-state';
import { AlertTriangle, Bot, Lightbulb, RefreshCw } from 'lucide-react';
import { aiFeatureLabel } from '@/config/ai-features';
import type { AiCfoContextPayload } from '@/types';

interface AiCfoWidgetProps {
  context: AiCfoContextPayload | null;
  financialDataReady: boolean;
  enabled?: boolean;
  /** Weekly briefing, rendered inside this one collapsed AI panel. */
  extra?: ReactNode;
}

/**
 * The single AI panel at the bottom of the dashboard: monthly advisor
 * + weekly briefing in one collapsed card, not two separate cards
 * among the decision figures.
 */
export function AiCfoWidget({ context, financialDataReady, enabled = true, extra }: AiCfoWidgetProps) {
  const { brief, isLoading, waitingForData, reload } = useAiCfoWidget(context, financialDataReady, enabled);
  const { allowed } = useTierFeature('ai');

  if (!enabled) {
    return null;
  }

  if (isLoading) {
    if (!allowed) {
      return (
        <TierGatedAiPanel
          featureLabel={aiFeatureLabel('monthly_advisor')}
          icon={Bot}
          title={aiFeatureLabel('monthly_advisor')}
          description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
        >
          <AiCfoLoadingState waitingForData={waitingForData} />
          {extra}
        </TierGatedAiPanel>
      );
    }
    return (
      <DashboardCollapsiblePanel
        id="ai-cfo"
        title="AI összegzés"
        summary="Betöltés…"
        description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
        icon={Bot}
      >
        <AiCfoLoadingState waitingForData={waitingForData} />
        {extra}
      </DashboardCollapsiblePanel>
    );
  }

  if (!brief) {
    return extra ? (
      <DashboardCollapsiblePanel id="ai-cfo" title="AI összegzés" summary="Összegzés" icon={Bot}>
        {extra}
      </DashboardCollapsiblePanel>
    ) : null;
  }

  if (!allowed) {
    return (
      <TierGatedAiPanel
        featureLabel={aiFeatureLabel('monthly_advisor')}
        icon={Bot}
        title={aiFeatureLabel('monthly_advisor')}
        description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
      >
        <p className="min-w-0 break-words text-sm leading-relaxed text-[#13233B] [overflow-wrap:anywhere]">{brief.summary}</p>
      </TierGatedAiPanel>
    );
  }

  return (
    <DashboardCollapsiblePanel
      id="ai-cfo"
      title="AI összegzés"
      summary={
        brief.warnings.length > 0
          ? `${brief.warnings.length} figyelmeztetés`
          : brief.tips.length > 0
            ? `${brief.tips.length} tanács`
            : 'Összefoglaló'
      }
      description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
      icon={Bot}
      action={
        <Button type="button" variant="ghost" size="sm" onClick={() => reload()} className="min-h-11 w-full gap-1.5 sm:w-auto" aria-label="AI összefoglaló frissítése">
          <RefreshCw size={14} />
          Frissítés
        </Button>
      }
    >
      <div className="flex flex-col gap-5 max-sm:gap-3">
        <p className="min-w-0 break-words text-sm leading-relaxed text-[#13233B] [overflow-wrap:anywhere]">{brief.summary}</p>

        {brief.tips.length > 0 ? (
          <div className="rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9] p-4 max-sm:p-3.5">
            <p className="flex items-center gap-2.5 text-sm font-bold text-[#13233B]">
              <IconPod icon={Lightbulb} tone="primary" /> Tanácsok
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#13233B]">
              {brief.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {brief.warnings.length > 0 ? (
          <div className="rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] p-4 max-sm:p-3.5">
            <p className="flex items-center gap-2.5 text-sm font-bold text-[#13233B]">
              <IconPod icon={AlertTriangle} tone="warning" /> Figyelmeztetések
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#13233B]">
              {brief.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {extra}
      </div>
    </DashboardCollapsiblePanel>
  );
}
