'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { IconPod, ProgressBar, StatusPill } from '@/components/design';
import { Button } from '@/components/ui/button';
import type { AiTravelDayPlan } from '@/types/ai';
import { formatHUF } from '@/utils';
import { CalendarDays, ChevronDown } from 'lucide-react';

type TravelDayItineraryProps = {
  days: AiTravelDayPlan[];
};

export function TravelDayItinerary({ days: unsortedDays }: TravelDayItineraryProps) {
  // Napsorrend garantáltan időrendi, a terv sorrendjétől függetlenül.
  const days = [...unsortedDays].sort((a, b) => a.day - b.day);
  const [openDays, setOpenDays] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(days.slice(0, 3).map((d) => [d.day, true])),
  );

  const toggle = (day: number) => {
    setOpenDays((prev) => ({ ...prev, [day]: !prev[day] }));
  };

  const costs = days.map((d) => d.estimated_daily_cost);
  const maxCost = Math.max(...costs, 1);
  const minCost = Math.min(...costs, maxCost);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {days.map((day) => {
        const isOpen = openDays[day.day] ?? false;
        const isExpensive = day.estimated_daily_cost >= maxCost * 0.9 && days.length > 1;
        const isCheap = day.estimated_daily_cost <= minCost * 1.1 && days.length > 1;
        const tone = isExpensive ? 'warning' : isCheap ? 'success' : 'primary';

        return (
          <article
            key={day.day}
            className="rounded-[10px] border border-[#E6E3F2] bg-white p-4"
          >
            <div className="flex items-start gap-2.5">
              <IconPod icon={CalendarDays} tone={tone} />
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-bold leading-snug text-[#211D33]">
                  {day.day}. nap — {day.title}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <StatusPill status={isExpensive ? 'warning' : isCheap ? 'success' : 'primary'}>
                    {formatHUF(day.estimated_daily_cost)}
                  </StatusPill>
                  {isExpensive ? <StatusPill status="warning">Drágább nap</StatusPill> : null}
                  {isCheap ? <StatusPill status="success">Olcsóbb nap</StatusPill> : null}
                </div>
              </div>
            </div>
            <ProgressBar
              value={day.estimated_daily_cost}
              max={maxCost}
              size="md"
              tone="thresholds"
              className="mt-3"
            />
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="mb-1 -ml-2 mt-1 min-h-11 gap-1 px-3 text-xs sm:min-h-7"
              onClick={() => toggle(day.day)}
              aria-expanded={isOpen}
              aria-label={`${day.day}. nap programjának ${isOpen ? 'összecsukása' : 'megnyitása'}`}
            >
              <ChevronDown
                size={14}
                className={classNames('transition-transform', isOpen && 'rotate-180')}
              />
              {isOpen ? 'Összecsukás' : 'Program megnyitása'}
            </Button>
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
