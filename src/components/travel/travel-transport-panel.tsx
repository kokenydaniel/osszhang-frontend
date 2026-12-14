'use client';

import { SectionPanel, StatusPill } from '@/components/design';
import { HELP } from '@/config/help';
import { formatTransportDetail } from '@/calculations/travel';
import { formatHUF } from '@/utils';
import type { AiTravelTransportDetail } from '@/types/ai';
import { transportVisual } from './travel-visual';

type TravelTransportPanelProps = {
  detail?: AiTravelTransportDetail;
  plain?: boolean;
};

export function TravelTransportPanel({ detail, plain = false }: TravelTransportPanelProps) {
  if (!detail) return null;

  const visual = transportVisual(detail.mode);

  const content = (
    <div className="space-y-3 text-sm">
      <p className="text-[21px] font-extrabold tabular-nums text-[#211D33]">
        {formatHUF(detail.estimated_cost)}
      </p>
      <p className="leading-relaxed text-[#6E6A82]">{detail.description}</p>
      <ul className="list-disc space-y-1 pl-5 text-[#6E6A82]">
        {formatTransportDetail(detail).slice(1).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );

  if (plain) return content;

  return (
    <SectionPanel
      tone={visual.tone}
      icon={visual.icon}
      title="Közlekedés költsége"
      description={detail.already_booked ? 'Már lefoglalva — nincs extra közlekedési tétel' : HELP.travel.transportMode}
      badge={
        detail.already_booked ? (
          <StatusPill status="success" dot>
            Lefoglalva
          </StatusPill>
        ) : (
          <StatusPill status="warning">Nincs lefoglalva</StatusPill>
        )
      }
    >
      {content}
    </SectionPanel>
  );
}
