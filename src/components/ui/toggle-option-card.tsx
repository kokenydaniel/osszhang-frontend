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
        'focus-visible:ring-2 focus-visible:ring-[#1673C4]/30',
        disabled && 'cursor-not-allowed opacity-50',
        checked
          ? classNames('border-[#1673C4] bg-[#E3EEF9]/60 ring-1 ring-[#1673C4]/20', activeClassName)
          : 'border-[#D9E2EF] bg-white hover:bg-[#EEF4FB]',
      )}
    >
      <div
        className={classNames(
          'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] transition-colors',
          checked
            ? iconClassName ?? 'bg-[#E3EEF9] text-[#125E9F]'
            : 'bg-[#EEF4FB] text-[#5A6B84]',
        )}
      >
        <Icon size={18} strokeWidth={2} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-[#13233B] leading-snug">{title}</p>
        {description ? (
          <p className="text-[13px] text-[#5A6B84] mt-1 leading-relaxed">{description}</p>
        ) : null}
      </div>
      <div className="flex h-[34px] shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
        <Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
      </div>
    </div>
  );
}
