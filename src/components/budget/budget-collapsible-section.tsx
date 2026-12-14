'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { IconPod, StatusPill } from '@/components/design';

/**
 * Budget-only collapsible section: collapsed by default on mobile and
 * desktop, summary is title + total + status only. An explicit open/close
 * choice is remembered for the session; explanatory text lives inside.
 */
export function BudgetCollapsibleSection({
  storageKey,
  title,
  totalLabel,
  statusLabel,
  statusTone = 'primary',
  icon,
  children,
}: {
  storageKey: string;
  title: string;
  totalLabel?: string;
  statusLabel?: string;
  statusTone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  icon?: LucideIcon;
  children: React.ReactNode;
}) {
  const key = `budget-section-v3:${storageKey}`;
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setOpen((prev) => {
      try {
        sessionStorage.setItem(key, prev ? '0' : '1');
      } catch {
        /* session only */
      }
      return !prev;
    });
  };

  return (
    <section
      aria-label={title}
      className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-left"
      >
        {icon ? <IconPod icon={icon} size="sm" /> : null}
        <span className="min-w-0 flex-1 break-words text-[17px] font-bold leading-tight text-[#211D33]">
          {title}
        </span>
        {statusLabel ? <StatusPill status={statusTone}>{statusLabel}</StatusPill> : null}
        {totalLabel ? (
          <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#211D33]">
            {totalLabel}
          </b>
        ) : null}
        <ChevronDown
          size={18}
          aria-hidden
          className={classNames(
            'shrink-0 text-[#6E6A82] transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open ? <div className="mt-3 min-w-0">{children}</div> : null}
    </section>
  );
}
