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
          ? 'border-[#1673C4]/40 bg-[#E3EEF9] text-[#125E9F]'
          : 'border-[#D9E2EF] bg-white text-[#5A6B84]',
        !disabled && !pending && !active && 'cursor-pointer hover:border-[#1673C4]/50 hover:bg-[#E3EEF9]/60 hover:text-[#13233B]',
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
