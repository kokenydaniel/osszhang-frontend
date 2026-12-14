'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { Wallet } from 'lucide-react';

export interface HeroCardStat {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'success' | 'danger' | 'warning';
}

/**
 * Shared hero figure card (original purple theme): one big number the page
 * is about ("Még elkölthető" on the budget page; net worth / remaining
 * goal etc. elsewhere), its exact formula/hint, and supporting stats.
 * Values arrive pre-formatted so any module/currency can reuse it.
 */
export function HeroCard({
  // negative kept for API compatibility; design hero is solid purple either way
  label,
  value,
  hint,
  note,
  stats,
  icon: Icon = Wallet,
  negative = false,
  children,
  className,
}: {
  label: string;
  value: string;
  /** Exact meaning/formula of the figure, shown under the label. */
  hint?: string;
  /** Secondary line under the value (e.g. forecast or shortfall note). */
  note?: React.ReactNode;
  stats?: HeroCardStat[];
  icon?: LucideIcon;
  negative?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={classNames(
        'min-w-0 max-w-full rounded-[10px] border border-[#6D5DF6] bg-[#6D5DF6] p-[22px] text-white max-sm:p-3.5',
        className,
      )}
      aria-label={label}
      data-negative={negative || undefined}
    >
      <p className="flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#DCD6FF] max-sm:text-[11px]">
        <Icon size={18} aria-hidden className="shrink-0 max-sm:size-4" />
        <span className="min-w-0 truncate sm:whitespace-normal">{label}</span>
      </p>
      <p className="mb-0.5 mt-1.5 max-w-full text-[44px] font-extrabold leading-[1.05] tracking-[-0.02em] break-words [overflow-wrap:anywhere] tabular-nums max-sm:mt-1 max-sm:whitespace-nowrap max-sm:text-[30px]">
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 min-w-0 break-words text-sm leading-relaxed text-[#E4E0FF] max-sm:mt-1 max-sm:line-clamp-1 max-sm:text-[13px] max-sm:leading-snug">
          {hint}
        </p>
      ) : null}
      {note ? (
        <div className="mt-1 min-w-0 max-w-full break-words text-sm text-[#E4E0FF] [&>*]:max-w-full max-sm:line-clamp-1 max-sm:text-[13px] max-sm:leading-snug">
          {note}
        </div>
      ) : null}
      {stats && stats.length > 0 ? (
        <dl
          className={classNames(
            'mt-4 grid min-w-0 gap-x-4 gap-y-3 border-t border-white/35 pt-3 max-sm:mt-2.5 max-sm:gap-x-3 max-sm:pt-2.5 sm:flex sm:flex-wrap sm:gap-x-8',
            stats.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
          )}
        >
          {stats.map((stat, index) => (
            // Mobile hero = figure + two secondary stats side by side;
            // further stats stay on sm+ (their figures live in the
            // page detail / formula text as well).
            <div key={stat.label} className={classNames('min-w-0 max-w-full', index >= 2 && 'max-sm:hidden')}>
              <dt className="truncate text-xs font-bold uppercase tracking-[0.06em] text-[#DCD6FF] max-sm:text-[11px] sm:whitespace-normal">{stat.label}</dt>
              <dd className="mt-1 break-words [overflow-wrap:anywhere] text-[19px] font-extrabold leading-tight tabular-nums max-sm:mt-0.5 max-sm:whitespace-nowrap max-sm:text-base">{stat.value}</dd>
              {stat.hint ? <dd className="min-w-0 break-words text-[13px] leading-snug text-[#E4E0FF] max-sm:hidden">{stat.hint}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
      {children ? <div className="min-w-0 max-w-full [&>*]:max-w-full">{children}</div> : null}
    </section>
  );
}
