'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { SummaryHeader } from './summary-header';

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
        className="flex min-h-11 w-full min-w-0 items-center px-3.5 py-2.5 text-left hover:bg-[#F4F2FE] transition-colors sm:px-[22px] sm:py-3"
        onClick={() => {
          if (onOpenChange) {
            onOpenChange(!open);
          } else {
            setUncontrolledOpen((prev) => !prev);
          }
        }}
        aria-expanded={open}
      >
        <SummaryHeader
          title={<h3>{title}</h3>}
          titleClassName="text-sm leading-snug text-[#211D33]"
          subtitle={description}
          pills={
            badge ? (
              <span className="text-xs font-bold uppercase tracking-[0.06em] leading-[18px] text-[#6E6A82] bg-[#F4F2FE] px-[9px] py-[2px] rounded-full">
                {badge}
              </span>
            ) : undefined
          }
          open={open}
          chevronClassName="text-muted-foreground"
        />
      </button>
      {open ? <div className="section-panel-body border-t border-[#E6E3F2] p-3.5 space-y-3 max-sm:space-y-2.5 sm:p-[22px]">{children}</div> : null}
    </section>
  );
}
