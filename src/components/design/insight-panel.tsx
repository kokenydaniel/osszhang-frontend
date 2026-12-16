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
      <div className="flex min-w-0 max-w-full flex-col gap-4 max-sm:gap-2.5 [&>*]:min-w-0 [&>*]:max-w-full">
        {children}
        {rows && rows.length > 0 ? (
          <dl className="flex min-w-0 flex-col divide-y divide-[#D9E2EF]">
            {rows.map((row, i) => (
              // Name + amount on one line at every width; the hint is
              // the thin second line under the name (truncated mobile).
              <div
                key={i}
                className="flex min-w-0 flex-row items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 max-sm:py-2 sm:items-baseline sm:gap-4"
              >
                <dt className="min-w-0 flex-1 break-words text-[13px] leading-snug text-[#5A6B84] [&>*]:max-w-full max-sm:truncate">
                  {row.label}
                  {row.hint ? (
                    <span className="mt-0.5 block min-w-0 break-words text-xs leading-snug max-sm:truncate">{row.hint}</span>
                  ) : null}
                </dt>
                <dd
                  className={
                    row.emphasis
                      ? 'shrink-0 whitespace-nowrap text-sm font-bold leading-snug tabular-nums text-[#13233B] sm:max-w-[55%] sm:whitespace-normal sm:text-right [&>*]:max-w-full'
                      : 'shrink-0 whitespace-nowrap text-sm font-semibold leading-snug tabular-nums text-[#13233B] sm:max-w-[55%] sm:whitespace-normal sm:text-right [&>*]:max-w-full'
                  }
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {footer ? (
          <div className="min-w-0 break-words text-[13px] leading-relaxed text-[#5A6B84] [&>*]:max-w-full">{footer}</div>
        ) : null}
      </div>
    </SectionPanel>
  );
}
