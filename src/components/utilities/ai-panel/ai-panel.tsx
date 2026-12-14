'use client';

import React, { useState, useCallback } from 'react';

import { canLoadUtilityAnomalies } from '@/helpers/dashboard-access';
import { useAuthStore } from '@/stores/useAuthStore';
import { HELP } from '@/config/help';
import { IconPod, InsightPanel } from '@/components/design';
import { Button } from '@/components/ui/button';
import { TierGatedAiPanel } from '@/components/subscription/TierGatedAiPanel';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { ensureUtilityAnomaliesLoaded } from '@/helpers/utility-anomalies-loader';
import { RefreshCw, Sparkles } from 'lucide-react';
import { formatNumber } from '@/utils';
import type { AiUtilityAnomalies } from '@/types';

interface AiPanelProps {
  selectedMonth: number;
  selectedYear: number;
}

export function UtilitiesAiPanel({ selectedMonth, selectedYear }: AiPanelProps) {
  const { user } = useAuthStore();
  const canLoadAnomalies = canLoadUtilityAnomalies(user);

  const [anomalies, setAnomalies] = useState<AiUtilityAnomalies | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await ensureUtilityAnomaliesLoaded(selectedYear, selectedMonth, { force: true });
      setAnomalies(data);
    } catch (error) {
      console.error('[UtilitiesAiPanel] refresh failed', error);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, selectedYear]);

  if (!canLoadAnomalies) {
    return (
      <TierGatedAiPanel
        featureLabel="AI anomáliafigyelés"
        icon={Sparkles}
        title="AI anomáliafigyelés"
        titleInfo={HELP.utilities.aiAnomaly}
        description="A modell szokatlan rezsiértékeket keres a havi adatokban"
        action={
          <TierGatedButton feature="ai" featureLabel="AI anomáliafigyelés" variant="ghost" size="xs" showBadge={false} className="min-h-11 w-full sm:w-auto">
            Premium csomag
          </TierGatedButton>
        }
      >
        {null}
      </TierGatedAiPanel>
    );
  }

  if (!anomalies?.anomalies?.length) return null;

  return (
    <InsightPanel
      tone="warning"
      icon={Sparkles}
      title="AI anomáliafigyelés"
      description="A modell az alábbi szokatlan értékeket észlelte"
      action={
        <Button
          variant="ghost"
          size="xs"
          loading={loading}
          onClick={() => void refresh()}
          className="min-h-11 w-full px-3 sm:w-auto"
          aria-label="AI anomáliák frissítése"
        >
          <RefreshCw size={11} aria-hidden /> Frissítés
        </Button>
      }
    >
      <ul className="flex flex-col">
        {anomalies.anomalies.map(
          (an: { meter_id: number; meter_name: string; actual: number; expected: number; reason: string }) => (
            <li
              key={`${an.meter_id}-${an.actual}`}
              className="flex items-start gap-2.5 border-b border-[#E6E3F2] py-2.5 text-sm last:border-0"
            >
              <IconPod icon={Sparkles} tone="warning" />
              <span className="min-w-0 break-words">
                <b className="font-medium text-foreground">{an.meter_name}</b>: {an.reason}{' '}
                <span className="text-muted-foreground">
                  (tény: {formatNumber(an.actual)}, várható: {formatNumber(Math.round(an.expected))})
                </span>
              </span>
            </li>
          ),
        )}
      </ul>
      <p className="text-xs text-[#6E6A82]">{HELP.utilities.aiAnomaly}</p>
    </InsightPanel>
  );
}
