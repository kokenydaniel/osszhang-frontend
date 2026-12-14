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
        'relative overflow-hidden rounded-xl border border-primary/25 bg-primary/5 p-4 shadow-soft sm:p-5',
        className,
      )}
      aria-label={label}
    >
      <div className="absolute inset-x-0 top-0 h-[2px] bg-primary" aria-hidden />
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-wider text-primary">
            <Icon size={12} aria-hidden /> {label}
          </p>
          <p
            className={classNames(
              'mt-1 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl',
              negative ? 'text-rose-600' : 'text-foreground',
            )}
          >
            {value}
          </p>
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
          {note ? <div className="mt-1.5 text-xs text-muted-foreground">{note}</div> : null}
        </div>
        {stats && stats.length > 0 ? (
          <dl className="flex flex-wrap gap-x-6 gap-y-3">
            {stats.map((stat) => (
              <div key={stat.label} className="min-w-0">
                <dt className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                  {stat.label}
                </dt>
                <dd
                  className={classNames(
                    'mt-0.5 text-base font-semibold tabular-nums',
                    stat.tone === 'danger'
                      ? 'text-rose-600'
                      : stat.tone === 'success'
                        ? 'text-emerald-600'
                        : stat.tone === 'warning'
                          ? 'text-amber-600'
                          : 'text-foreground',
                  )}
                >
                  {stat.value}
                </dd>
                {stat.hint ? <dd className="text-[0.65rem] text-muted-foreground">{stat.hint}</dd> : null}
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      {children}
    </section>
  );
}
