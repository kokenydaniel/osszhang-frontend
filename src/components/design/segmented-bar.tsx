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

const DEFAULT_COLORS = ['bg-[#6D5DF6]', 'bg-[#E8890C]', 'bg-[#2E7CD6]', 'bg-[#1E9E6A]'];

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
        className="my-3 flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAF7]"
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
      <ul className="flex flex-col">
        {segments.map((seg, i) => (
          <li key={seg.label} className="flex items-center justify-between gap-3 border-b border-[#E6E3F2] py-2 text-sm leading-snug last:border-0">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <span
                className={classNames(
                  'h-2 w-2 shrink-0 rounded-full',
                  seg.colorClassName ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length],
                )}
                aria-hidden
              />
              <span className="truncate">{seg.label}</span>
              {seg.hint ? <span className="shrink-0 text-xs">· {seg.hint}</span> : null}
            </span>
            <span className="shrink-0 font-bold leading-snug tabular-nums text-[#211D33]">
              {seg.valueLabel ?? seg.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
