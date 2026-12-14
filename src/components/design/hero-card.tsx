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
        'min-w-0 max-w-full rounded-[10px] border border-[#6D5DF6] bg-[#6D5DF6] p-[22px] text-white max-sm:p-4',
        className,
      )}
      aria-label={label}
      data-negative={negative || undefined}
    >
      <p className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#DCD6FF]">
        <Icon size={18} aria-hidden className="shrink-0" />
        <span className="min-w-0 break-words">{label}</span>
      </p>
      <p className="mb-0.5 mt-1.5 max-w-full text-[44px] font-extrabold leading-[1.05] tracking-[-0.02em] break-words [overflow-wrap:anywhere] tabular-nums max-sm:text-[32px]">
        {value}
      </p>
      {hint ? <p className="mt-1.5 min-w-0 break-words text-sm leading-relaxed text-[#E4E0FF]">{hint}</p> : null}
      {note ? (
        <div className="mt-1 min-w-0 max-w-full break-words text-sm text-[#E4E0FF] [&>*]:max-w-full">{note}</div>
      ) : null}
      {stats && stats.length > 0 ? (
        <dl className="mt-4 grid min-w-0 grid-cols-1 min-[400px]:grid-cols-2 gap-x-4 gap-y-3 border-t border-white/35 pt-3 sm:flex sm:flex-wrap sm:gap-x-8">
          {stats.map((stat) => (
            <div key={stat.label} className="min-w-0 max-w-full">
              <dt className="break-words text-xs font-bold uppercase tracking-[0.06em] text-[#DCD6FF]">{stat.label}</dt>
              <dd className="mt-1 break-words [overflow-wrap:anywhere] text-[19px] font-extrabold leading-tight tabular-nums">{stat.value}</dd>
              {stat.hint ? <dd className="min-w-0 break-words text-[13px] leading-snug text-[#E4E0FF]">{stat.hint}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
      {children ? <div className="min-w-0 max-w-full [&>*]:max-w-full">{children}</div> : null}
    </section>
  );
}
