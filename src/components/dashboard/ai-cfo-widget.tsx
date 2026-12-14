'use client';

import { IconPod, SectionPanel } from '@/components/design';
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
}

export function AiCfoWidget({ context, financialDataReady, enabled = true }: AiCfoWidgetProps) {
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
        </TierGatedAiPanel>
      );
    }
    return (
      <SectionPanel
        title={aiFeatureLabel('monthly_advisor')}
        description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
        icon={Bot}
      >
        <AiCfoLoadingState waitingForData={waitingForData} />
      </SectionPanel>
    );
  }

  if (!brief) {
    return null;
  }

  if (!allowed) {
    return (
      <TierGatedAiPanel
        featureLabel={aiFeatureLabel('monthly_advisor')}
        icon={Bot}
        title={aiFeatureLabel('monthly_advisor')}
        description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
      >
        <p className="text-sm leading-relaxed text-[#211D33]">{brief.summary}</p>
      </TierGatedAiPanel>
    );
  }

  return (
    <SectionPanel
      title={aiFeatureLabel('monthly_advisor')}
      description="Személyre szabott havi összefoglaló, tanácsok és figyelmeztetések a rögzített adataidból"
      icon={Bot}
      action={
        <Button type="button" variant="ghost" size="sm" onClick={() => reload()} className="min-h-11 w-full gap-1.5 sm:w-auto" aria-label="AI összefoglaló frissítése">
          <RefreshCw size={14} />
          Frissítés
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm leading-relaxed text-[#211D33]">{brief.summary}</p>

        {brief.tips.length > 0 ? (
          <div className="rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD] p-4">
            <p className="flex items-center gap-2.5 text-sm font-bold text-[#211D33]">
              <IconPod icon={Lightbulb} tone="primary" /> Tanácsok
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#211D33]">
              {brief.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {brief.warnings.length > 0 ? (
          <div className="rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] p-4">
            <p className="flex items-center gap-2.5 text-sm font-bold text-[#211D33]">
              <IconPod icon={AlertTriangle} tone="warning" /> Figyelmeztetések
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-[#211D33]">
              {brief.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </SectionPanel>
  );
}
