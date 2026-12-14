'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { IconPod, StatusPill } from '@/components/design';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { travelClient } from '@/lib/api-client';
import { formatHUF } from '@/utils';
import { useWalletStore } from '@/stores/useWalletStore';
import type { SavedTravelPlanRecord } from '@/types/travel';
import { transportModeLabel } from '@/calculations/travel';
import { MapPin, MapPinned, Plane } from 'lucide-react';

export function DashboardTravelWidget() {
  const activeWalletId = useWalletStore((s) => s.activeWalletId);
  const [plans, setPlans] = useState<SavedTravelPlanRecord[]>([]);

  useEffect(() => {
    let cancelled = false;
    void travelClient.listPlans(activeWalletId).then((rows) => {
      if (!cancelled) setPlans(rows.slice(0, 3));
    });
    return () => {
      cancelled = true;
    };
  }, [activeWalletId]);

  if (plans.length === 0) return null;

  const upcoming = plans.find((p) => p.target_date) ?? plans[0];

  return (
    <DashboardCollapsiblePanel
      id="travel-plans"
      icon={MapPinned}
      title="Közelgő utazások"
      summary={
        upcoming?.target_date
          ? `${upcoming.destination} · ${upcoming.target_date}`
          : `${plans.length} terv`
      }
      description="Mentett utazási tervek és becsült költségek"
      action={
        <Link href="/tools/travel" className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-xs font-bold text-[#5748D6] hover:underline">
          Utazástervező
        </Link>
      }
    >
      <div className="space-y-3">
        {plans.map((plan) => (
          <div key={plan.id} className="flex flex-wrap items-center gap-3 text-sm">
            <IconPod icon={plan.target_date ? Plane : MapPin} tone="info" />
            <div className="min-w-0 flex-1">
              <p className="break-words font-bold text-[#211D33]">{plan.destination}</p>
              <p className="text-[13px] text-[#6E6A82]">
                {plan.duration_days} nap · {transportModeLabel(plan.transport_mode)}
                {plan.target_date ? ` · ${plan.target_date}` : ''}
              </p>
            </div>
            <span className="flex shrink-0 flex-col items-end gap-1 max-sm:basis-full max-sm:items-start">
              <span className="break-words font-bold tabular-nums text-[#211D33] [overflow-wrap:anywhere]">
                {formatHUF(plan.total_estimated_cost)}
              </span>
              {plan.target_date ? <StatusPill status="info">{plan.target_date}</StatusPill> : null}
            </span>
          </div>
        ))}
        {upcoming?.target_date ? (
          <p className="border-t border-[#E6E3F2] pt-2 text-[13px] text-[#6E6A82]">
            Következő: {upcoming.destination} — {upcoming.target_date}
          </p>
        ) : null}
      </div>
    </DashboardCollapsiblePanel>
  );
}
