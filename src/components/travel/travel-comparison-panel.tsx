'use client';

import { IconPod, StatusPill } from '@/components/design';
import { DisclosureSection } from './travel-disclosure';
import { HELP } from '@/config/help';
import { comparisonRows } from '@/calculations/travel';
import { formatHUF } from '@/utils';
import type { AiTravelComparison } from '@/types/ai';
import { MapPinned, Scale, Sparkles, TrendingDown, Wallet, type LucideIcon } from 'lucide-react';
import type { IconPodTone } from '@/components/design';

const ROW_VISUALS: Record<string, { icon: LucideIcon; tone: IconPodTone }> = {
  minimum: { icon: TrendingDown, tone: 'success' },
  requested: { icon: Wallet, tone: 'primary' },
  planned: { icon: MapPinned, tone: 'info' },
  comfort: { icon: Sparkles, tone: 'warning' },
};

type TravelComparisonPanelProps = {
  comparison?: AiTravelComparison;
  plain?: boolean;
};

export function TravelComparisonPanel({ comparison, plain = false }: TravelComparisonPanelProps) {
  const rows = comparisonRows(comparison);
  if (!rows.length) return null;

  const cheapest = Math.min(...rows.map((row) => row.total_huf));
  const content = (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {rows.map((row) => {
        const visual = ROW_VISUALS[row.key] ?? { icon: Scale, tone: 'neutral' as IconPodTone };
        return (
          <div key={row.key} className="rounded-[10px] border border-[#E6E3F2] bg-white p-4">
            <div className="flex items-center gap-2.5">
              <IconPod icon={visual.icon} tone={visual.tone} />
              <p className="min-w-0 flex-1 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                {row.label}
              </p>
              {row.total_huf === cheapest && rows.length > 1 ? (
                <StatusPill status="success" dot>
                  Olcsóbb
                </StatusPill>
              ) : null}
            </div>
            <p className="mt-2 text-[21px] font-extrabold tabular-nums text-[#211D33]">
              {formatHUF(row.total_huf)}
            </p>
            <p className="mt-1 text-sm leading-snug text-[#6E6A82]">{row.summary}</p>
          </div>
        );
      })}
    </div>
  );

  if (plain) return content;

  return (
    <DisclosureSection
      id="cost-comparison"
      title="Költség összehasonlítás"
      description={HELP.travel.comparison}
      icon={Scale}
      statusLabel={`${rows.length} változat`}
      statusTone="info"
      summary={formatHUF(cheapest)}
    >
      {content}
    </DisclosureSection>
  );
}
