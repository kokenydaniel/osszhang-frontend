'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import classNames from 'classnames';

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
        className="flex min-h-11 w-full items-start justify-between gap-3 px-[22px] py-3.5 text-left transition-colors hover:bg-[#EFEDFD]/60 max-sm:px-4"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1">
          <h5 className="text-[15px] font-bold text-[#211D33]">{title}</h5>
          {description ? (
            <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">{description}</p>
          ) : null}
        </div>
        {open ? (
          <ChevronUp size={16} className="mt-0.5 shrink-0 text-[#6E6A82]" />
        ) : (
          <ChevronDown size={16} className="mt-0.5 shrink-0 text-[#6E6A82]" />
        )}
      </button>
      {open ? <div className="space-y-4 border-t border-[#E6E3F2] px-[22px] py-4 max-sm:px-4">{children}</div> : null}
    </section>
  );
}
