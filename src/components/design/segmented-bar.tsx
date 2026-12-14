'use client';

import classNames from 'classnames';

export interface SegmentedBarSegment {
  label: string;
  value: number;
  /** Pre-formatted value shown in the legend (defaults to the raw number). */
  valueLabel?: string;
  /** Extra legend text, e.g. "42% a bevételből". */
  hint?: string;
  /** Tailwind bg class; defaults cycle the original purple family. */
  colorClassName?: string;
}

const DEFAULT_COLORS = ['bg-primary', 'bg-violet-300', 'bg-violet-500', 'bg-muted-foreground/40'];

/**
 * Shared proportional bar with legend (fixed vs variable on budget;
 * asset mix, cover split etc. elsewhere). Segment widths are shares of
 * the segment total; negative values are clamped to 0 for the bar.
 */
export function SegmentedBar({
  segments,
  ariaLabel,
  className,
}: {
  segments: SegmentedBarSegment[];
  ariaLabel?: string;
  className?: string;
}) {
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);
  return (
    <div className={className}>
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={
          ariaLabel ??
          segments.map((seg) => `${seg.label}: ${seg.valueLabel ?? seg.value}`).join(', ')
        }
      >
        {total > 0
          ? segments.map((seg, i) => (
              <span
                key={seg.label}
                className={classNames('h-full', seg.colorClassName ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length])}
                style={{ width: `${(Math.max(0, seg.value) / total) * 100}%` }}
              />
            ))
          : null}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {segments.map((seg, i) => (
          <li key={seg.label} className="flex items-baseline justify-between gap-3 text-xs">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <span
                className={classNames(
                  'h-2 w-2 shrink-0 rounded-full',
                  seg.colorClassName ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length],
                )}
                aria-hidden
              />
              <span className="truncate">{seg.label}</span>
              {seg.hint ? <span className="shrink-0 text-[0.65rem]">· {seg.hint}</span> : null}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-foreground">
              {seg.valueLabel ?? seg.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
