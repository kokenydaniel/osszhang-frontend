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
  /** Per-item card classes, e.g. "max-sm:hidden" for a figure the hero already shows / a zero stat. */
  className?: string;
}

interface MetricStripProps {
  items: MetricItem[];
  columns?: 2 | 3 | 4 | 5 | 6;
  className?: string;
  variant?: 'unified' | 'separated';
  /** Replaces the default responsive column classes (e.g. in a narrow column). */
  gridClassName?: string;
}

const toneClass: Record<NonNullable<MetricItem['tone']>, { value: string; icon: string; bar: string; sparkStroke: string; sparkFill: string }> = {
  default: {
    value: 'text-foreground',
    icon: 'text-foreground/70 bg-muted/50',
    bar: 'bg-foreground/15',
    sparkStroke: 'oklch(0.50 0.012 245)',
    sparkFill: 'oklch(0.50 0.012 245 / 0.18)',
  },
  primary: {
    value: 'text-foreground',
    icon: 'text-primary bg-primary/12',
    bar: 'bg-primary',
    sparkStroke: '#1673C4',
    sparkFill: 'rgb(22 115 196 / 0.22)',
  },
  success: {
    value: 'text-foreground',
    icon: 'text-emerald-700 bg-chart-3/12',
    bar: 'bg-chart-3',
    sparkStroke: 'oklch(0.65 0.18 150)',
    sparkFill: 'oklch(0.65 0.18 150 / 0.22)',
  },
  danger: {
    value: 'text-foreground',
    icon: 'text-rose-700 bg-chart-5/12',
    bar: 'bg-chart-5',
    sparkStroke: 'oklch(0.62 0.22 25)',
    sparkFill: 'oklch(0.62 0.22 25 / 0.22)',
  },
  warning: {
    value: 'text-foreground',
    icon: 'text-amber-700 bg-chart-4/12',
    bar: 'bg-chart-4',
    sparkStroke: 'oklch(0.72 0.16 60)',
    sparkFill: 'oklch(0.72 0.16 60 / 0.22)',
  },
  info: {
    value: 'text-foreground',
    icon: 'text-cyan-700 bg-chart-2/12',
    bar: 'bg-chart-2',
    sparkStroke: 'oklch(0.62 0.16 200)',
    sparkFill: 'oklch(0.62 0.16 200 / 0.22)',
  },
};

/* Two columns already at 360px: with p-3.5 cards, 11px labels and a
   15px amount, even "1 169 121 Ft" fits a ~164px card on one line. */
const columnGridClass: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
};

const separatedCardClass =
  'relative flex h-full min-w-0 max-w-full flex-col rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3';

const unifiedCellClass =
  'relative flex min-w-0 max-w-full flex-col gap-2 bg-white p-3 group max-sm:gap-1 sm:p-4 lg:p-[22px] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-[#F7F9FC] transition-colors';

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
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      {Icon && (
        <div className={classNames('flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] sm:h-7 sm:w-7', iconClass)}>
          <Icon size={14} strokeWidth={2.2} />
        </div>
      )}
      <span className={metricLabelClassName('min-w-0', 'flex-1', 'truncate sm:whitespace-normal')}>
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
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      {Icon && (
        <div className={classNames('flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] sm:h-7 sm:w-7', iconClass)}>
          <Icon size={14} strokeWidth={2.2} />
        </div>
      )}
      <span className={metricLabelClassName('min-w-0', 'flex-1', 'truncate sm:whitespace-normal')}>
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
          'grid min-w-0 max-w-full gap-[14px] max-sm:gap-2.5',
          gridClassName ?? columnGridClass[cols] ?? 'grid-cols-1',
          className,
        )}
      >
        {items.map((m, i) => {
          const t = toneClass[m.tone || 'default'];
          const TrendIcon = m.trend ? trendIconMap[m.trend] : null;
          return (
            <motion.article
              key={i}
              {...metricMotionProps(reduceMotion, i, 6)}
              className={classNames(separatedCardClass, m.className)}
            >
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <MetricLabelRow iconClass={t.icon} label={m.label} info={m.info} />
                {m.action ? <div className="min-w-0 max-w-full shrink-0 max-sm:w-full [&>*]:max-w-full [&_a]:max-w-full [&_button]:max-w-full">{m.action}</div> : null}
              </div>
              <div className="flex items-end justify-between gap-2 min-w-0">
                <div className={classNames('mt-1 min-w-0 max-w-full break-normal [overflow-wrap:normal] hyphens-none text-[15px] min-[400px]:text-base sm:text-[21px] font-extrabold tabular-nums leading-tight [&>*]:max-w-full', m.tone === 'danger' ? 'text-[#DE3B4B]' : 'text-[#13233B]')}>
                  {m.value}
                </div>
                {m.sparkline && m.sparkline.length > 1 && (
                  <span className="hidden shrink-0 min-[480px]:block" aria-hidden><Sparkline values={m.sparkline} stroke={t.sparkStroke} fill={t.sparkFill} height={28} width={70} /></span>
                )}
              </div>
              {(m.hint || m.trend) && (
                <div className="mt-1 flex flex-wrap items-start gap-x-1.5 gap-y-1 text-xs sm:text-[13px] text-[#5A6B84] min-w-0">
                  {TrendIcon && (
                    <span className={classNames('inline-flex h-[22px] max-w-full min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap font-medium px-[9px] rounded-full text-xs leading-none [&_svg]:block [&_svg]:shrink-0', trendToneMap[m.trend!])}>
                      <TrendIcon size={12} strokeWidth={2.5} className="shrink-0" />
                      <span className="min-w-0 truncate">{m.trendValue}</span>
                    </span>
                  )}
                  {m.hint && <span className="min-w-0 max-w-full break-words leading-snug [&>*]:max-w-full max-sm:line-clamp-1">{m.hint}</span>}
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
        'grid min-w-0 max-w-full gap-px overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-[#D9E2EF]',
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
            className={classNames(unifiedCellClass, 'isolate', m.className)}
          >
            <span className={classNames('absolute inset-y-0 left-0 z-[1] w-[2px] opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 transition-opacity', t.bar)} />
            <div className="relative z-[1] flex min-w-0 flex-wrap items-start justify-between gap-2">
              <MetricLabelRowCompact icon={Icon} iconClass={t.icon} label={m.label} info={m.info} />
              {m.action ? <div className="min-w-0 max-w-full shrink-0 max-sm:w-full [&>*]:max-w-full [&_a]:max-w-full [&_button]:max-w-full">{m.action}</div> : null}
            </div>
            <div className="relative z-[1] flex items-end justify-between gap-2 min-w-0">
              <div className={classNames('min-w-0 max-w-full break-normal [overflow-wrap:normal] hyphens-none text-[15px] min-[400px]:text-base sm:text-xl md:text-[1.4rem] font-extrabold tabular-nums tracking-tight leading-tight [&>*]:max-w-full', t.value)}>
                {m.value}
              </div>
              {m.sparkline && m.sparkline.length > 1 && (
                <span className="hidden shrink-0 min-[480px]:block" aria-hidden><Sparkline values={m.sparkline} stroke={t.sparkStroke} fill={t.sparkFill} height={22} width={56} /></span>
              )}
            </div>
            {(m.hint || m.trend) && (
              <div className="relative z-[1] flex flex-wrap items-start gap-x-1.5 gap-y-1 text-xs text-foreground/70 min-h-[1rem] min-w-0">
                {TrendIcon && (
                  <span className={classNames('inline-flex h-[22px] max-w-full min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap font-medium px-[9px] rounded-full text-xs leading-none [&_svg]:block [&_svg]:shrink-0', trendToneMap[m.trend!])}>
                    <TrendIcon size={12} strokeWidth={2.5} className="shrink-0" />
                    <span className="min-w-0 truncate">{m.trendValue}</span>
                  </span>
                )}
                {m.hint && <span className="min-w-0 max-w-full break-words leading-snug [&>*]:max-w-full max-sm:line-clamp-1">{m.hint}</span>}
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
