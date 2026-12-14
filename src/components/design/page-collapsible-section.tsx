'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import classNames from 'classnames';

export function PageCollapsibleSection({
  title,
  description,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  children,
  className,
}: {
  title: string;
  description?: string;
  badge?: string;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;

  return (
    <section className={classNames('rounded-[10px] border border-[#E6E3F2] bg-white overflow-hidden', className)}>
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F4F2FE] transition-colors sm:px-[22px]"
        onClick={() => {
          if (onOpenChange) {
            onOpenChange(!open);
          } else {
            setUncontrolledOpen((prev) => !prev);
          }
        }}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold leading-snug text-[#211D33]">{title}</h3>
            {badge ? (
              <span className="text-xs font-bold uppercase tracking-[0.06em] leading-[18px] text-[#6E6A82] bg-[#F4F2FE] px-[9px] py-[2px] rounded-full">
                {badge}
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="text-[13px] text-[#6E6A82] mt-1 leading-relaxed">{description}</p>
          ) : null}
        </div>
        {open ? (
          <ChevronUp size={18} className="shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown size={18} className="shrink-0 text-muted-foreground" />
        )}
      </button>
      {open ? <div className="border-t border-[#E6E3F2] p-4 space-y-3 sm:p-[22px]">{children}</div> : null}
    </section>
  );
}
