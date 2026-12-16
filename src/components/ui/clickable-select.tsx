'use client';

import { ChevronDown } from 'lucide-react';
import classNames from 'classnames';

export interface ClickableSelectOption {
  value: string;
  label: string;
}

export function ClickableSelect({
  value,
  onChange,
  options,
  title,
  disabled,
  className,
  tone = 'neutral',
}: {
  value: string;
  onChange: (value: string) => void;
  options: ClickableSelectOption[];
  title: string;
  disabled?: boolean;
  className?: string;
  tone?: 'neutral' | 'warning' | 'success';
}) {
  const toneClass =
    tone === 'success'
      ? 'border-[#D9E2EF] bg-[#E7F6EE] text-[#177A4C] hover:bg-[#E7F6EE]'
      : tone === 'warning'
        ? 'border-[#F2DCAE] bg-[#FDF0DC] text-[#9A5F04] hover:bg-[#FDF0DC]'
        : 'border-[#D9E2EF] bg-white text-[#13233B] hover:bg-[#EEF4FB]';

  return (
    <label
      title={title}
      className={classNames(
        'group relative inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-[8px] border px-2.5 py-1 max-lg:min-h-11 transition-colors',
        'cursor-pointer focus-within:ring-2 focus-within:ring-[#1673C4]/30',
        disabled && 'cursor-not-allowed opacity-60',
        toneClass,
        className,
      )}
    >
      <select
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={title}
        className={classNames(
          'min-w-0 max-w-full cursor-pointer appearance-none truncate bg-transparent pr-5 text-xs max-lg:text-base leading-normal font-medium outline-none',
          disabled && 'cursor-not-allowed',
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        strokeWidth={2.5}
        className="pointer-events-none absolute right-2 text-[#5A6B84]"
        aria-hidden
      />
    </label>
  );
}
