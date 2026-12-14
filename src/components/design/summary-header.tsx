'use client';

import type { ReactNode } from 'react';
import classNames from 'classnames';
import { ChevronDown } from 'lucide-react';

/**
 * Shared summary header for collapsible sections/panels: the inner
 * content of the toggle button (callers keep the button itself, so
 * aria-expanded / onClick / padding / hover stay theirs).
 *
 * One row at every width (64–72px with the callers' padding): icon +
 * title (single line, truncated on mobile — never letter-by-letter) +
 * amount (right, tabular, no wrap) + chevron. Subtitle/status pills
 * form the thin second line under the title on mobile; from sm up the
 * pills sit next to the amount as before. Pills render twice (one per
 * breakpoint, display:none removes the other from the a11y tree) —
 * they are status labels, never interactive controls.
 */

const summaryTitleBaseClassName =
  'min-w-0 break-normal hyphens-none [overflow-wrap:normal] font-bold leading-tight';

/** Default title styling (17px). Reuse when a header is built by hand. */
export const summaryTitleClassName = `${summaryTitleBaseClassName} text-[17px] text-[#211D33]`;

export interface SummaryHeaderProps {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  pills?: ReactNode;
  amount?: ReactNode;
  /** Rotates the chevron when true. */
  open?: boolean;
  showChevron?: boolean;
  chevronSize?: number;
  /** Replaces the default chevron color, e.g. "text-white" on dark. */
  chevronClassName?: string;
  /**
   * Replaces the default title size/color (the no-letter-break base is
   * always applied), e.g. "text-sm text-[#211D33]".
   */
  titleClassName?: string;
  className?: string;
}

export function SummaryHeader({
  icon,
  title,
  subtitle,
  pills,
  amount,
  open = false,
  showChevron = true,
  chevronSize = 18,
  chevronClassName,
  titleClassName,
  className,
}: SummaryHeaderProps) {
  const chevron = showChevron ? (
    <ChevronDown
      size={chevronSize}
      aria-hidden
      className={classNames(
        'shrink-0 transition-transform',
        chevronClassName ?? 'text-[#6E6A82]',
        open && 'rotate-180',
      )}
    />
  ) : null;
  const hasMetaLine = Boolean(subtitle || pills);

  return (
    <span
      className={classNames(
        'flex w-full min-w-0 items-center gap-x-3 max-sm:gap-x-2.5',
        className,
      )}
    >
      {icon ? <span className="flex shrink-0 items-center">{icon}</span> : null}
      <span className="min-w-0 flex-1">
        <span
          className={classNames(
            'block truncate sm:whitespace-normal',
            titleClassName
              ? `${summaryTitleBaseClassName} ${titleClassName}`
              : summaryTitleClassName,
          )}
        >
          {title}
        </span>
        {hasMetaLine ? (
          <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[13px] leading-snug text-[#6E6A82]">
            {subtitle ? (
              <span className="min-w-0 truncate sm:whitespace-normal">{subtitle}</span>
            ) : null}
            {pills ? (
              <span className="flex min-w-0 shrink-0 flex-wrap items-center gap-1.5 sm:hidden">
                {pills}
              </span>
            ) : null}
          </span>
        ) : null}
      </span>
      {pills ? (
        <span className="hidden shrink-0 flex-wrap items-center gap-2 sm:flex">{pills}</span>
      ) : null}
      {amount ? (
        <span className="shrink-0 whitespace-nowrap tabular-nums">{amount}</span>
      ) : null}
      {chevron}
    </span>
  );
}
