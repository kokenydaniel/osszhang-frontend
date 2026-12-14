'use client';

import type { LucideIcon } from 'lucide-react';
import { SectionPanel } from './SectionPanel';
import type { IconPodTone } from './IconPod';

export interface InsightPanelRow {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  emphasis?: boolean;
}

/**
 * Shared "expert panel" shell for insight sections across the app
 * (fixed/variable, liquidity, subscriptions on budget; net worth,
 * insurance cover, debt cost elsewhere). Wraps SectionPanel so every
 * module's insight panels share title/icon/padding, and offers a
 * label/value row list for the common case.
 */
export function InsightPanel({
  title,
  description,
  icon,
  tone = 'primary',
  badge,
  action,
  rows,
  footer,
  children,
  className,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  tone?: IconPodTone;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  rows?: InsightPanelRow[];
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <SectionPanel
      title={title}
      description={description}
      icon={icon}
      tone={tone}
      badge={badge}
      action={action}
      className={className}
    >
      <div className="flex flex-col gap-4">
        {children}
        {rows && rows.length > 0 ? (
          <dl className="flex flex-col divide-y divide-[#E6E3F2]">
            {rows.map((row, i) => (
              <div key={i} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                <dt className="min-w-0 text-[13px] leading-snug text-[#6E6A82]">
                  {row.label}
                  {row.hint ? <span className="mt-0.5 block text-xs leading-snug">{row.hint}</span> : null}
                </dt>
                <dd
                  className={
                    row.emphasis
                      ? 'min-w-0 max-w-[55%] break-words text-right text-sm font-bold leading-snug tabular-nums text-[#211D33]'
                      : 'min-w-0 max-w-[55%] break-words text-right text-sm font-semibold leading-snug tabular-nums text-[#211D33]'
                  }
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {footer ? <div className="text-[13px] leading-relaxed text-[#6E6A82]">{footer}</div> : null}
      </div>
    </SectionPanel>
  );
}
