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
        'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[0.8rem] font-medium transition-colors duration-100 touch-manipulation sm:min-h-9',
        active
          ? 'border-primary/40 bg-primary/10 text-primary'
          : 'border-border bg-card text-muted-foreground',
        !disabled && !pending && !active && 'hover:border-foreground/25 hover:bg-muted/40 hover:text-foreground cursor-pointer',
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
