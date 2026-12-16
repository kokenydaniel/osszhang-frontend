'use client';

import type { LucideIcon } from 'lucide-react';
import classNames from 'classnames';

export function SettingsBlock({
  title,
  description,
  icon: Icon,
  toneClassName,
  children,
  footer,
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  toneClassName?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white">
      <header className="flex items-start gap-3 px-[22px] pt-[22px] max-sm:px-3 max-sm:pt-3">
        <div
          className={classNames(
            'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]',
            toneClassName,
          )}
        >
          <Icon size={18} strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-bold leading-tight text-[#13233B]">{title}</h3>
          {description && <p className="mt-1 text-[13px] leading-relaxed text-[#5A6B84] max-sm:hidden">{description}</p>}
        </div>
      </header>
      <div className="p-[22px] pt-4 max-sm:p-3 max-sm:pt-2.5 [&_input]:min-h-11 sm:[&_input]:min-h-9 [&_select]:min-h-11 sm:[&_select]:min-h-9">{children}</div>
      {footer ? (
        <div className="flex flex-wrap justify-end gap-2 border-t border-[#D9E2EF] bg-[#E3EEF9]/60 px-[22px] py-3.5 max-sm:px-4 [&>*]:min-h-11 [&>*]:flex-1 sm:[&>*]:min-h-9 sm:[&>*]:flex-none">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
