'use client';

import { IconPod, SectionPanel, StatusPill } from '@/components/design';
import { SkeletonTableSection } from '@/components/design/skeleton-primitives';
import { Button } from '@/components/ui/button';
import { formatDate, formatHUF, sortByEntryDateDesc } from '@/utils';
import type { SavedTravelPlanRecord } from '@/types/travel';
import { transportModeLabel } from '@/calculations/travel';
import { ChevronDown, History, Trash2 } from 'lucide-react';
import classNames from 'classnames';
import { useSessionOpenIds } from './travel-disclosure';
import { transportVisual } from './travel-visual';

type TravelHistoryPanelProps = {
  plans: SavedTravelPlanRecord[];
  loading: boolean;
  onLoad: (plan: SavedTravelPlanRecord) => void;
  onDelete: (plan: SavedTravelPlanRecord) => void;
};

export function TravelHistoryPanel({ plans, loading, onLoad, onDelete }: TravelHistoryPanelProps) {
  const [openIds, toggleOpen] = useSessionOpenIds('history');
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
      className="max-sm:p-3 max-sm:[&_header_p]:hidden"
      icon={History}
      tone="info"
      title="Korábbi tervek"
      description="Az utolsó generált utazási tervek, legújabb elöl"
      badge={<span className="max-sm:hidden"><StatusPill status="primary">{plans.length} terv</StatusPill></span>}
    >
      <div className="flex flex-col">
        {chronological.map((plan) => {
          const visual = transportVisual(plan.transport_mode);
          const open = openIds.has(plan.id);
          const withinBudget = plan.total_budget >= plan.total_estimated_cost;
          return (
            <div
              key={plan.id}
              className="border-b border-[#E6E3F2] py-1 first:pt-0 last:border-0 last:pb-0"
            >
              <button
                type="button"
                onClick={() => toggleOpen(plan.id)}
                aria-expanded={open}
                aria-label={`${plan.destination} terv részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
                className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left max-sm:min-h-[64px] max-sm:flex-nowrap max-sm:py-2.5"
              >
                <IconPod icon={visual.icon} tone={visual.tone} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-[#211D33]">{plan.destination}</span>
                  <span className="hidden text-xs tabular-nums text-[#6E6A82] max-sm:block">
                    {plan.duration_days} nap · {plan.travelers_count} fő · keret {formatHUF(plan.total_budget)}
                  </span>
                </span>
                <span className={withinBudget ? 'max-sm:hidden' : undefined}>
                  <StatusPill status={withinBudget ? 'success' : 'warning'}>
                    {withinBudget ? 'Keretben' : 'Keret felett'}
                  </StatusPill>
                </span>
                <b className="shrink-0 whitespace-nowrap text-sm tabular-nums text-[#211D33]">
                  {formatHUF(plan.total_estimated_cost)}
                </b>
                <ChevronDown size={16} aria-hidden className={classNames('shrink-0 text-[#6E6A82] transition-transform', open && 'rotate-180')} />
              </button>
              {open ? (
                <div className="space-y-3 pb-3 pl-11 pr-1 max-sm:pl-1">
                  <p className="break-words text-[13px] text-[#6E6A82]">
                    {transportModeLabel(plan.transport_mode)}
                    {plan.created_at ? ` · ${formatDate(plan.created_at)}` : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status="neutral">{plan.duration_days} nap</StatusPill>
                    <StatusPill status="neutral">{plan.travelers_count} fő</StatusPill>
                    <span className="whitespace-nowrap text-sm tabular-nums text-[#6E6A82]">
                      Keret: {formatHUF(plan.total_budget)}
                    </span>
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
              ) : null}
            </div>
          );
        })}
      </div>
    </SectionPanel>
  );
}
