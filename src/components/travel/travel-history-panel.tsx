'use client';

import { IconPod, SectionPanel, StatusPill } from '@/components/design';
import { SkeletonTableSection } from '@/components/design/skeleton-primitives';
import { Button } from '@/components/ui/button';
import { formatDate, formatHUF, sortByEntryDateDesc } from '@/utils';
import type { SavedTravelPlanRecord } from '@/types/travel';
import { transportModeLabel } from '@/calculations/travel';
import { History, Trash2 } from 'lucide-react';
import { transportVisual } from './travel-visual';

type TravelHistoryPanelProps = {
  plans: SavedTravelPlanRecord[];
  loading: boolean;
  onLoad: (plan: SavedTravelPlanRecord) => void;
  onDelete: (plan: SavedTravelPlanRecord) => void;
};

export function TravelHistoryPanel({ plans, loading, onLoad, onDelete }: TravelHistoryPanelProps) {
  if (loading && plans.length === 0) {
    return <SkeletonTableSection rows={2} />;
  }

  if (plans.length === 0) {
    return null;
  }

  const chronological = sortByEntryDateDesc(
    plans,
    (plan) => plan.created_at ?? plan.target_date,
    (plan) => plan.id,
  );

  return (
    <SectionPanel
      icon={History}
      tone="info"
      title="Korábbi tervek"
      description="Az utolsó generált utazási tervek, legújabb elöl"
      badge={<StatusPill status="primary">{plans.length} terv</StatusPill>}
    >
      <div className="flex flex-col">
        {chronological.map((plan) => {
          const visual = transportVisual(plan.transport_mode);
          return (
            <div
              key={plan.id}
              className="flex flex-col gap-3 border-b border-[#E6E3F2] py-3 first:pt-0 last:border-0 last:pb-0"
            >
              <div className="flex items-start gap-2.5">
                <IconPod icon={visual.icon} tone={visual.tone} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-bold text-[#211D33]">{plan.destination}</p>
                  <p className="mt-0.5 text-[13px] text-[#6E6A82]">
                    {transportModeLabel(plan.transport_mode)}
                    {plan.created_at ? ` · ${formatDate(plan.created_at)}` : ''}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <StatusPill status="neutral">{plan.duration_days} nap</StatusPill>
                    <StatusPill status="neutral">{plan.travelers_count} fő</StatusPill>
                    <span className="whitespace-nowrap text-sm font-extrabold tabular-nums text-[#211D33]">
                      {formatHUF(plan.total_estimated_cost)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-11 flex-1 px-4 sm:min-h-8"
                  onClick={() => onLoad(plan)}
                  aria-label={`${plan.destination} terv megnyitása`}
                >
                  Megnyitás
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="min-h-11 px-3 text-destructive sm:min-h-8"
                  onClick={() => onDelete(plan)}
                  aria-label={`${plan.destination} terv törlése`}
                >
                  <Trash2 size={14} /> Törlés
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </SectionPanel>
  );
}
