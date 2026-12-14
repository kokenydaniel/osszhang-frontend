'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { SummaryHeader } from '@/components/design/summary-header';

export function SettingsCollapsibleSection({
  title,
  description,
  defaultOpen = false,
  children,
  className,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className={classNames('overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white', className)}>
      <button
        type="button"
        className="flex min-h-11 w-full min-w-0 items-center px-[22px] py-3.5 text-left transition-colors hover:bg-[#EFEDFD]/60 max-sm:min-h-[56px] max-sm:px-3 max-sm:py-2.5"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <SummaryHeader
          title={<h5>{title}</h5>}
          titleClassName="text-[15px] text-[#211D33]"
          subtitle={description}
          open={open}
          chevronSize={16}
        />
      </button>
      {open ? <div className="space-y-4 border-t border-[#E6E3F2] px-[22px] py-4 max-sm:space-y-3 max-sm:px-3 max-sm:py-3">{children}</div> : null}
    </section>
  );
}
