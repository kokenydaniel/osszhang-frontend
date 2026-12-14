'use client';

import { Loader2, type LucideIcon } from 'lucide-react';
import classNames from 'classnames';

export function PermissionChip({
  label,
  icon: Icon,
  active,
  disabled,
  pending,
  onClick,
  title,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  disabled?: boolean;
  pending?: boolean;
  onClick?: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled || pending}
      onClick={onClick}
      title={title}
      className={classNames(
        'inline-flex min-h-11 touch-manipulation items-center gap-1.5 rounded-full border px-[9px] py-[2px] text-xs font-bold transition-colors duration-100 sm:min-h-9',
        active
          ? 'border-[#6D5DF6]/40 bg-[#EFEDFD] text-[#5748D6]'
          : 'border-[#E6E3F2] bg-white text-[#6E6A82]',
        !disabled && !pending && !active && 'cursor-pointer hover:border-[#6D5DF6]/50 hover:bg-[#EFEDFD]/60 hover:text-[#211D33]',
        disabled && 'cursor-default opacity-80',
        pending && 'opacity-60 pointer-events-none',
      )}
    >
      {pending ? (
        <Loader2 size={12} className="animate-spin shrink-0" aria-hidden />
      ) : (
        <Icon size={12} strokeWidth={2.4} className="shrink-0" />
      )}
      {label}
    </button>
  );
}
