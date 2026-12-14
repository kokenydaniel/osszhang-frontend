'use client';

import * as React from 'react';
import classNames from 'classnames';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  id,
  className,
  'aria-label': ariaLabel,
}: SwitchProps) {
  return (
    <label
      htmlFor={id}
      className={classNames(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer select-none items-center after:absolute after:-inset-y-2.5 after:inset-x-0 after:content-[""]',
        disabled && 'cursor-not-allowed opacity-50',
        className,
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-label={ariaLabel}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={classNames(
          'pointer-events-none absolute inset-0 rounded-full transition-colors duration-200',
          'bg-[#CFC9EC] peer-checked:bg-[#6D5DF6]',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-[#6D5DF6]/30',
        )}
      />
      <span
        aria-hidden
        className={classNames(
          'pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm',
          'transition-transform duration-200 ease-in-out',
          'peer-checked:translate-x-5',
        )}
      />
    </label>
  );
}
