'use client';

import Link from 'next/link';
import { Sparkles, ChevronRight } from 'lucide-react';
import { AccentPanel } from '@/components/design';
import { HELP } from '@/config/help';
import type { AiUtilityAnomalies } from '@/types';

type Props = {
  anomalies: AiUtilityAnomalies;
};

export function DashboardMetersAnomalyBanner({ anomalies }: Props) {
  const items = anomalies.anomalies ?? [];
  if (items.length === 0) return null;

  return (
    <AccentPanel
      tone="warning"
      icon={Sparkles}
      title="AI anomáliák ezen a hónapon"
      titleInfo={HELP.meters.aiAnomaly}
      description={`${items.length} szokatlan fogyasztási érték`}
      action={
        <Link
          href="/rezsi-es-kozmuvek?view=meters"
          className="text-xs font-bold text-[#125E9F] hover:underline shrink-0 inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 px-2 -my-2"
        >
          Mérőórák <ChevronRight size={11} />
        </Link>
      }
    >
      <ul className="space-y-1.5">
        {items.slice(0, 4).map((a) => (
          <li key={`${a.meter_id}-${a.actual}`} className="flex items-start gap-2 text-sm text-[#13233B]">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#E8890C]" />
            <span>
              <b className="font-bold text-[#13233B]">{a.meter_name}</b>: {a.reason}
            </span>
          </li>
        ))}
        {items.length > 4 ? (
          <li className="text-[13px] text-[#5A6B84]">+{items.length - 4} további</li>
        ) : null}
      </ul>
    </AccentPanel>
  );
}
