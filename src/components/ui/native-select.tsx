'use client';

import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import classNames from 'classnames';

export interface NativeSelectProps extends Omit<React.ComponentProps<'select'>, 'size'> {
  /** Compact inline variant (filters, table cells). */
  size?: 'sm' | 'default';
  /** Layout classes for the positioning wrapper (e.g. flex-1 in a row). */
  wrapperClassName?: string;
  /** Replaces the default white surface (semantic tone selects). */
  surfaceClassName?: string;
}

/**
 * Shared native <select> in the new design tokens: white flat surface,
 * #D9E2EF border, 8px radius, 44px touch height on mobile, chevron
 * affordance. Use instead of hand-rolled select class strings so every
 * create/edit form looks the same.
 */
export function NativeSelect({
  className,
  size = 'default',
  wrapperClassName,
  surfaceClassName,
  children,
  ...props
}: NativeSelectProps) {
  return (
    <span className={classNames('relative block w-full min-w-0', wrapperClassName)}>
      <select
        data-slot="native-select"
        className={classNames(
          'w-full min-w-0 appearance-none truncate rounded-[8px] border pr-9 pl-3 text-sm max-lg:text-base leading-normal outline-none transition-colors',
          'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30',
          'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
          'aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20',
          size === 'sm' ? 'h-8 max-lg:h-11 text-xs max-lg:text-base' : 'h-9 max-lg:h-11',
          surfaceClassName ?? 'border-[#D9E2EF] bg-white text-[#13233B]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        strokeWidth={2.2}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#5A6B84]"
      />
    </span>
  );
}
