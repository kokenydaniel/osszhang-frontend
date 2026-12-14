'use client';

import type { LucideIcon } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import classNames from 'classnames';

export interface ToggleOptionCardProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  icon: LucideIcon;
  title: string;
  description?: string;
  iconClassName?: string;
  activeClassName?: string;
  disabled?: boolean;
}

export function ToggleOptionCard({
  checked,
  onCheckedChange,
  icon: Icon,
  title,
  description,
  iconClassName,
  activeClassName,
  disabled,
}: ToggleOptionCardProps) {
  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-pressed={checked}
      aria-disabled={disabled}
      onClick={() => !disabled && onCheckedChange(!checked)}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCheckedChange(!checked);
        }
      }}
      className={classNames(
        'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[10px] border p-4 text-left transition-colors outline-none',
        'focus-visible:ring-2 focus-visible:ring-[#6D5DF6]/30',
        disabled && 'cursor-not-allowed opacity-50',
        checked
          ? classNames('border-[#6D5DF6] bg-[#EFEDFD]/60 ring-1 ring-[#6D5DF6]/20', activeClassName)
          : 'border-[#E6E3F2] bg-white hover:bg-[#F4F2FE]',
      )}
    >
      <div
        className={classNames(
          'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] transition-colors',
          checked
            ? iconClassName ?? 'bg-[#EFEDFD] text-[#5748D6]'
            : 'bg-[#F4F2FE] text-[#6E6A82]',
        )}
      >
        <Icon size={18} strokeWidth={2} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[#211D33] leading-snug">{title}</p>
        {description ? (
          <p className="text-[13px] text-[#6E6A82] mt-1 leading-relaxed">{description}</p>
        ) : null}
      </div>
      <div className="flex h-[34px] shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
      </div>
    </div>
  );
}
