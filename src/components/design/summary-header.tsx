'use client';

import type { ReactNode } from 'react';
import classNames from 'classnames';
import { ChevronDown } from 'lucide-react';

/**
 * Shared summary header for collapsible sections/panels: the inner
 * content of the toggle button (callers keep the button itself, so
 * aria-expanded / onClick / padding / hover stay theirs).
 *
 * Mobile (<sm): two rows — icon + title full width on row 1 (the title
 * wraps at word boundaries only, never letter-by-letter), then pills +
 * amount (right-aligned, tabular, no wrap) + chevron on row 2, indented
 * to align under the title when an icon is present. Desktop (sm+): a
 * single row, title flex-1, pills/amount/chevron shrink-0. With neither
 * pills nor amount, the chevron sits at the right of row 1.
 */

const summaryTitleBaseClassName =
  'min-w-0 break-normal hyphens-none [overflow-wrap:normal] font-bold leading-tight';

/** Default title styling (17px). Reuse when a header is built by hand. */
export const summaryTitleClassName = `${summaryTitleBaseClassName} text-[17px] text-[#211D33]`;

/** Icon pod (34px) + row gap (12px): row 2 aligns under the title. */
const iconIndentClassName = 'pl-[46px] sm:pl-0';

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
  const hasSecondRow = Boolean(pills || amount);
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

  return (
    <span
      className={classNames(
        'flex w-full min-w-0 flex-col gap-y-1 sm:flex-row sm:items-center sm:gap-x-3',
        className,
      )}
    >
      <span className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
        {icon ? <span className="flex shrink-0 items-center">{icon}</span> : null}
        <span className="min-w-0 flex-1">
          <span
            className={classNames(
              'block',
              titleClassName
                ? `${summaryTitleBaseClassName} ${titleClassName}`
                : summaryTitleClassName,
            )}
          >
            {title}
          </span>
          {subtitle ? (
            <span className="mt-1 block min-w-0 text-[13px] leading-relaxed text-[#6E6A82]">
              {subtitle}
            </span>
          ) : null}
        </span>
        {!hasSecondRow ? chevron : null}
      </span>
      {hasSecondRow ? (
        <span
          className={classNames(
            'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:shrink-0 sm:flex-nowrap',
            icon ? iconIndentClassName : null,
          )}
        >
          {pills ? (
            <span className="flex min-w-0 flex-wrap items-center gap-2">{pills}</span>
          ) : null}
          {amount ? (
            <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{amount}</span>
          ) : null}
          {chevron ? (
            <span className={classNames('flex shrink-0', amount ? null : 'ml-auto')}>
              {chevron}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
