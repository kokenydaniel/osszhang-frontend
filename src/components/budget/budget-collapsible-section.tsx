'use client';

import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { IconPod, StatusPill, SummaryHeader } from '@/components/design';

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
      className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-3.5"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex min-h-11 w-full min-w-0 items-center text-left"
      >
        <SummaryHeader
          icon={icon ? <IconPod icon={icon} size="sm" /> : undefined}
          title={title}
          pills={
            statusLabel ? <StatusPill status={statusTone}>{statusLabel}</StatusPill> : undefined
          }
          amount={
            totalLabel ? (
              <b className="text-[15px] text-[#211D33]">{totalLabel}</b>
            ) : undefined
          }
          open={open}
        />
      </button>
      {open ? <div className="section-panel-body mt-3 min-w-0 max-sm:mt-2.5">{children}</div> : null}
    </section>
  );
}
