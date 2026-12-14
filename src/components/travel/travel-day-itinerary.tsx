'use client';

import classNames from 'classnames';
import { IconPod, ProgressBar, StatusPill } from '@/components/design';
import type { AiTravelDayPlan } from '@/types/ai';
import { formatHUF } from '@/utils';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { useSessionOpenIds } from './travel-disclosure';

type TravelDayItineraryProps = {
  days: AiTravelDayPlan[];
};

export function TravelDayItinerary({ days: unsortedDays }: TravelDayItineraryProps) {
  // Napsorrend garantáltan időrendi, a terv sorrendjétől függetlenül.
  const days = [...unsortedDays].sort((a, b) => a.day - b.day);
  // Days start collapsed; explicit opens are session-remembered.
  const [openDays, toggle] = useSessionOpenIds('itinerary-days');

  const costs = days.map((d) => d.estimated_daily_cost);
  const maxCost = Math.max(...costs, 1);
  const minCost = Math.min(...costs, maxCost);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {days.map((day) => {
        const isOpen = openDays.has(day.day);
        const isExpensive = day.estimated_daily_cost >= maxCost * 0.9 && days.length > 1;
        const isCheap = day.estimated_daily_cost <= minCost * 1.1 && days.length > 1;
        const tone = isExpensive ? 'warning' : isCheap ? 'success' : 'primary';

        return (
          <article
            key={day.day}
            className="rounded-[10px] border border-[#E6E3F2] bg-white p-4"
          >
            <button
              type="button"
              onClick={() => toggle(day.day)}
              aria-expanded={isOpen}
              aria-label={`${day.day}. nap programjának ${isOpen ? 'összecsukása' : 'megnyitása'}`}
              className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-left"
            >
              <IconPod icon={CalendarDays} tone={tone} />
              <span className="min-w-0 flex-1 break-words text-sm font-bold leading-snug text-[#211D33]">
                {day.day}. nap — {day.title}
              </span>
              {isExpensive ? <StatusPill status="warning">Drágább nap</StatusPill> : null}
              {isCheap ? <StatusPill status="success">Olcsóbb nap</StatusPill> : null}
              <b className="shrink-0 whitespace-nowrap text-sm tabular-nums text-[#211D33]">
                {formatHUF(day.estimated_daily_cost)}
              </b>
              <ChevronDown size={16} aria-hidden className={classNames('shrink-0 text-[#6E6A82] transition-transform', isOpen && 'rotate-180')} />
            </button>
            {isOpen ? (
              <ProgressBar
                value={day.estimated_daily_cost}
                max={maxCost}
                size="md"
                tone="thresholds"
                className="mb-3 mt-3"
              />
            ) : null}
            {isOpen ? (
              <ul className="list-disc space-y-1 pl-5 text-sm text-[#6E6A82]">
                {day.activities.map((activity) => (
                  <li key={activity}>{activity}</li>
                ))}
              </ul>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
