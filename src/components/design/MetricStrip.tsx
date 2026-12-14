'use client';

import classNames from 'classnames';
import { motion, useReducedMotion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Sparkline } from './Sparkline';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { metricLabelClassName } from './metric-label';

export interface MetricItem {
  label: string;
  value: React.ReactNode;
  info?: React.ReactNode;
  hint?: React.ReactNode;
  trend?: 'up' | 'down' | 'flat';
  trendValue?: string;
  tone?: 'default' | 'success' | 'danger' | 'warning' | 'primary' | 'info';
  icon?: LucideIcon;
  action?: React.ReactNode;
  sparkline?: number[];
  emphasis?: boolean;
}

interface MetricStripProps {
  items: MetricItem[];
  columns?: 2 | 3 | 4 | 5;
  className?: string;
  variant?: 'unified' | 'separated';
  /** Replaces the default responsive column classes (e.g. in a narrow column). */
  gridClassName?: string;
}

const toneClass: Record<NonNullable<MetricItem['tone']>, { value: string; icon: string; bg: string; bar: string; sparkStroke: string; sparkFill: string }> = {
  default: {
    value: 'text-foreground',
    icon: 'text-foreground/70 bg-muted/50',
    bg: 'bg-gradient-to-br from-muted/30 via-muted/10 to-transparent',
    bar: 'bg-foreground/15',
    sparkStroke: 'oklch(0.50 0.012 260)',
    sparkFill: 'oklch(0.50 0.012 260 / 0.18)',
  },
  primary: {
    value: 'text-foreground',
    icon: 'text-primary bg-primary/12',
    bg: 'bg-gradient-to-br from-primary/10 via-primary/5 to-transparent',
    bar: 'bg-primary',
    sparkStroke: 'oklch(0.56 0.24 275)',
    sparkFill: 'oklch(0.56 0.24 275 / 0.22)',
  },
  success: {
    value: 'text-foreground',
    icon: 'text-emerald-700 bg-chart-3/12',
    bg: 'bg-gradient-to-br from-chart-3/10 via-chart-3/5 to-transparent',
    bar: 'bg-chart-3',
    sparkStroke: 'oklch(0.65 0.18 150)',
    sparkFill: 'oklch(0.65 0.18 150 / 0.22)',
  },
  danger: {
    value: 'text-foreground',
    icon: 'text-rose-700 bg-chart-5/12',
    bg: 'bg-gradient-to-br from-chart-5/10 via-chart-5/5 to-transparent',
    bar: 'bg-chart-5',
    sparkStroke: 'oklch(0.62 0.22 25)',
    sparkFill: 'oklch(0.62 0.22 25 / 0.22)',
  },
  warning: {
    value: 'text-foreground',
    icon: 'text-amber-700 bg-chart-4/12',
    bg: 'bg-gradient-to-br from-chart-4/10 via-chart-4/5 to-transparent',
    bar: 'bg-chart-4',
    sparkStroke: 'oklch(0.72 0.16 60)',
    sparkFill: 'oklch(0.72 0.16 60 / 0.22)',
  },
  info: {
    value: 'text-foreground',
    icon: 'text-cyan-700 bg-chart-2/12',
    bg: 'bg-gradient-to-br from-chart-2/10 via-chart-2/5 to-transparent',
    bar: 'bg-chart-2',
    sparkStroke: 'oklch(0.62 0.16 200)',
    sparkFill: 'oklch(0.62 0.16 200 / 0.22)',
  },
};

const columnGridClass: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
};

const separatedCardClass =
  'group relative isolate flex h-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card p-3.5 shadow-soft [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-lift transition-shadow';

const unifiedCellClass =
  'relative flex min-w-0 flex-col gap-1.5 bg-card px-3 py-3 group sm:gap-2 sm:px-4 sm:py-4 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-muted/30 transition-colors';

function MetricLabelRow({
  icon: Icon,
  iconClass,
  label,
  info,
}: {
  icon?: LucideIcon;
  iconClass: string;
  label: string;
  info?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-[7rem] flex-1 items-center gap-1.5">
      {Icon && (
        <div className={classNames('flex h-7 w-7 shrink-0 items-center justify-center rounded-md', iconClass)}>
          <Icon size={13} strokeWidth={2.2} />
        </div>
      )}
      <span className={metricLabelClassName('min-w-0', 'flex-1', 'break-normal hyphens-auto')}>
        {label}
      </span>
      {info ? (
        <InfoTooltip content={info} className="shrink-0" label={`${label} – további információ`} />
      ) : null}
    </div>
  );
}

function MetricLabelRowCompact({
  icon: Icon,
  iconClass,
  label,
  info,
}: {
  icon?: LucideIcon;
  iconClass: string;
  label: string;
  info?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-[6.5rem] flex-1 items-center gap-1.5">
      {Icon && (
        <div className={classNames('flex h-6 w-6 shrink-0 items-center justify-center rounded-md', iconClass)}>
          <Icon size={11} strokeWidth={2.2} />
        </div>
      )}
      <span className={metricLabelClassName('min-w-0', 'flex-1', 'break-normal hyphens-auto')}>
        {label}
      </span>
      {info ? (
        <InfoTooltip content={info} className="shrink-0" label={`${label} – további információ`} />
      ) : null}
    </div>
  );
}
const trendIconMap = { up: TrendingUp, down: TrendingDown, flat: Minus };
const trendToneMap = {
  up: 'text-emerald-800 bg-emerald-600/15',
  down: 'text-rose-800 bg-rose-600/15',
  flat: 'text-foreground/75 bg-muted',
};

function metricMotionProps(reduceMotion: boolean | null, index: number, y: number) {
  if (reduceMotion) {
    return { initial: false as const, animate: undefined, transition: undefined };
  }

  return {
    initial: { y },
    animate: { y: 0 },
    transition: { duration: 0.18, delay: index * 0.02, ease: [0.22, 1, 0.36, 1] as const },
  };
}

export function MetricStrip({ items, columns = 4, className, variant = 'unified', gridClassName }: MetricStripProps) {
  const reduceMotion = useReducedMotion();

  if (!items.length) return null;
  const cols = Math.min(columns, items.length);

  if (variant === 'separated') {
    return (
      <div
        className={classNames(
          'grid gap-2 sm:gap-3',
          gridClassName ?? columnGridClass[cols] ?? 'grid-cols-1',
          className,
        )}
      >
        {items.map((m, i) => {
          const t = toneClass[m.tone || 'default'];
          const Icon = m.icon;
          const TrendIcon = m.trend ? trendIconMap[m.trend] : null;
          return (
            <motion.article
              key={i}
              {...metricMotionProps(reduceMotion, i, 6)}
              className={separatedCardClass}
            >
              <div className={classNames('pointer-events-none absolute inset-0', t.bg)} aria-hidden />
              <span className={classNames('absolute inset-x-0 top-0 z-[1] h-[2px]', t.bar)} />
              <div className="relative z-[1] mb-2 flex min-w-0 flex-wrap items-start justify-between gap-2">
                <MetricLabelRow icon={Icon} iconClass={t.icon} label={m.label} info={m.info} />
                {m.action ? <div className="shrink-0 max-sm:w-full">{m.action}</div> : null}
              </div>
              <div className="relative z-[1] flex items-end justify-between gap-2 min-w-0">
                <div className={classNames('min-w-0 text-lg min-[400px]:text-xl sm:text-[1.5rem] font-semibold tabular-nums tracking-tight leading-none', t.value)}>
                  {m.value}
                </div>
                {m.sparkline && m.sparkline.length > 1 && (
                  <span className="hidden shrink-0 min-[480px]:block" aria-hidden><Sparkline values={m.sparkline} stroke={t.sparkStroke} fill={t.sparkFill} height={28} width={70} /></span>
                )}
              </div>
              {(m.hint || m.trend) && (
                <div className="relative z-[1] mt-auto flex flex-wrap items-start gap-x-1.5 gap-y-1 pt-2 text-xs text-foreground/70 min-w-0">
                  {TrendIcon && (
                    <span className={classNames('inline-flex shrink-0 items-center gap-0.5 font-medium px-1.5 py-0.5 rounded text-[0.65rem] lg:text-xs', trendToneMap[m.trend!])}>
                      <TrendIcon size={10} strokeWidth={2.5} />
                      {m.trendValue}
                    </span>
                  )}
                  {m.hint && <span className="min-w-0 break-words leading-snug">{m.hint}</span>}
                </div>
              )}
            </motion.article>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={classNames(
        'grid gap-px overflow-hidden rounded-lg border border-border bg-border shadow-soft',
        gridClassName ?? columnGridClass[cols] ?? 'grid-cols-1',
        className,
      )}
    >
      {items.map((m, i) => {
        const t = toneClass[m.tone || 'default'];
        const Icon = m.icon;
        const TrendIcon = m.trend ? trendIconMap[m.trend] : null;
        return (
          <motion.div
            key={i}
            {...metricMotionProps(reduceMotion, i, 4)}
            className={classNames(unifiedCellClass, 'isolate')}
          >
            <div className={classNames('pointer-events-none absolute inset-0', t.bg)} aria-hidden />
            <span className={classNames('absolute inset-y-0 left-0 z-[1] w-[2px] opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 transition-opacity', t.bar)} />
            <div className="relative z-[1] flex min-w-0 flex-wrap items-start justify-between gap-2">
              <MetricLabelRowCompact icon={Icon} iconClass={t.icon} label={m.label} info={m.info} />
              {m.action ? <div className="shrink-0 max-sm:w-full">{m.action}</div> : null}
            </div>
            <div className="relative z-[1] flex items-end justify-between gap-2 min-w-0">
              <div className={classNames('min-w-0 text-base min-[400px]:text-lg sm:text-xl md:text-[1.4rem] font-semibold tabular-nums tracking-tight leading-none', t.value)}>
                {m.value}
              </div>
              {m.sparkline && m.sparkline.length > 1 && (
                <span className="hidden shrink-0 min-[480px]:block" aria-hidden><Sparkline values={m.sparkline} stroke={t.sparkStroke} fill={t.sparkFill} height={22} width={56} /></span>
              )}
            </div>
            {(m.hint || m.trend) && (
              <div className="relative z-[1] flex flex-wrap items-start gap-x-1.5 gap-y-1 text-xs text-foreground/70 min-h-[1rem] min-w-0">
                {TrendIcon && (
                  <span className={classNames('inline-flex shrink-0 items-center gap-0.5 font-medium px-1.5 py-0.5 rounded text-[0.65rem] lg:text-xs', trendToneMap[m.trend!])}>
                    <TrendIcon size={10} strokeWidth={2.5} />
                    {m.trendValue}
                  </span>
                )}
                {m.hint && <span className="min-w-0 break-words leading-snug">{m.hint}</span>}
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
