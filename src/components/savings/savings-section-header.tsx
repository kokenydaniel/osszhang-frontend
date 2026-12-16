'use client';

import type { LucideIcon } from 'lucide-react';
import { Plus } from 'lucide-react';
import { IconPod, type IconPodTone } from '@/components/design';

/**
 * Open, full-width savings section card. The approved savings layout
 * keeps accounts, goals and investments visible as compact rows; only
 * secondary detail (investment details, annual months, tax tagging)
 * collapses inside its own panel.
 */
export function SavingsSection({
  id,
  icon,
  tone = 'primary',
  title,
  description,
  totalLabel,
  addLabel,
  onAdd,
  headerAction,
  children,
}: {
  id?: string;
  icon: LucideIcon;
  tone?: IconPodTone;
  title: string;
  description: string;
  totalLabel?: string;
  addLabel?: string;
  onAdd?: () => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-label={title}
      className="scroll-mt-24 rounded-[14px] border border-[#DCE6F2] bg-white p-4 shadow-[0_1px_2px_rgba(11,61,110,0.04)] max-sm:p-3.5"
    >
      <header className="mb-1 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-start gap-3 max-sm:gap-2.5">
          <IconPod icon={icon} tone={tone} />
          <div className="min-w-0">
            <h2 className="text-[17px] font-extrabold leading-tight text-[#0B3D6E] max-sm:text-base">
              {title}
            </h2>
            <p className="mt-0.5 text-[13px] leading-snug text-[#64748B]">{description}</p>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {totalLabel ? (
            <b className="whitespace-nowrap text-[15px] tabular-nums text-[#0B3D6E] max-sm:text-sm">
              {totalLabel}
            </b>
          ) : null}
          {headerAction}
          {onAdd && addLabel ? (
            <button
              type="button"
              onClick={onAdd}
              aria-label={addLabel}
              title={addLabel}
              className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#1673C4] text-white transition-colors hover:bg-[#0B3D6E] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] sm:h-9 sm:w-9"
            >
              <Plus size={18} aria-hidden />
            </button>
          ) : null}
        </div>
      </header>
      {children}
    </section>
  );
}

export function SavingsGroupLabel({
  children,
  totalLabel,
}: {
  children: React.ReactNode;
  totalLabel?: string;
}) {
  return (
    <div className="mb-0.5 mt-3 flex items-baseline justify-between gap-3 first:mt-1">
      <h3 className="text-xs font-extrabold uppercase tracking-[0.05em] text-[#64748B]">
        {children}
      </h3>
      {totalLabel ? (
        <span className="shrink-0 whitespace-nowrap text-[13px] font-bold tabular-nums text-[#64748B]">
          {totalLabel}
        </span>
      ) : null}
    </div>
  );
}

export function SavingsEmptyRow({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-t border-[#DCE6F2] py-3 text-[13px] leading-relaxed text-[#64748B]">
      {children}
    </p>
  );
}
