'use client';

import type { LucideIcon } from 'lucide-react';
import { IconPod, StatusPill, type IconPodTone } from '@/components/design';

/**
 * Design section header for the savings card grids: 34px icon pod,
 * H2 17px, muted subtitle, total pill and the section action.
 * The cards below carry the white-card surface themselves.
 */
export function SavingsSectionHeader({
  icon,
  tone = 'primary',
  title,
  description,
  totalLabel,
  action,
}: {
  icon: LucideIcon;
  tone?: IconPodTone;
  title: string;
  description: string;
  totalLabel?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <IconPod icon={icon} tone={tone} />
        <div className="min-w-0">
          <h2 className="break-words text-[17px] font-bold leading-tight text-[#211D33]">{title}</h2>
          <p className="mt-0.5 text-[13px] text-[#6E6A82]">{description}</p>
        </div>
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-2 [&_button]:min-h-11">
        {totalLabel ? <span className="[&_span]:whitespace-nowrap"><StatusPill status="primary">{totalLabel}</StatusPill></span> : null}
        {action}
      </div>
    </header>
  );
}
