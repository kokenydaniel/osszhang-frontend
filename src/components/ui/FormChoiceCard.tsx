'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';

export interface FormChoiceCardProps {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description: string;
  example?: string;
  icon?: LucideIcon;
  badge?: string;
  warning?: string;
  className?: string;
  disabled?: boolean;
}

export function FormChoiceCard({
  selected,
  onSelect,
  title,
  description,
  example,
  icon: Icon,
  badge,
  warning,
  className,
  disabled = false,
}: FormChoiceCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={classNames(
        'min-h-11 w-full cursor-pointer rounded-[10px] border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        selected
          ? 'border-[#6D5DF6] bg-[#EFEDFD]/60 ring-1 ring-[#6D5DF6]/20'
          : 'border-[#E6E3F2] bg-white hover:bg-[#F4F2FE]',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={classNames(
            'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
            selected ? 'border-[#6D5DF6] bg-[#6D5DF6]' : 'border-[#CFC9EC] bg-white',
          )}
          aria-hidden
        >
          {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {Icon && (
              <span
                className={classNames(
                  'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]',
                  selected ? 'bg-[#EFEDFD] text-[#5748D6]' : 'bg-[#F4F2FE] text-[#6E6A82]',
                )}
              >
                <Icon size={14} strokeWidth={2.2} />
              </span>
            )}
            <span className="min-w-0 break-words text-sm font-bold leading-snug text-[#211D33]">{title}</span>
            {badge && (
              <span className="rounded-full bg-[#FDF0DC] px-[9px] py-[2px] text-xs font-bold leading-[18px] text-[#9A5F04]">
                {badge}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[13px] text-[#6E6A82] leading-relaxed">{description}</p>
          {example && (
            <p className="mt-1 text-xs leading-snug text-[#6E6A82] italic">Példa: {example}</p>
          )}
          {selected && warning && (
            <p className="mt-2 text-[13px] text-[#9A5F04] bg-[#FDF0DC] border border-[#F2DCAE] rounded-[8px] px-3 py-2 leading-relaxed">
              {warning}
            </p>
          )}
        </div>
      </div>
    </button>
  );
}
