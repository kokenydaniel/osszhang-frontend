'use client';

import { Trash2 } from 'lucide-react';

export function DangerZonePanel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label="Veszélyzóna" className="mt-4 overflow-hidden rounded-[10px] border border-[#F3C2C8] bg-white">
      <header className="flex items-start gap-3 bg-[#FDEBEC] px-[22px] py-4 max-sm:px-4">
        <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-white text-[#B42332]">
          <Trash2 size={18} strokeWidth={2} />
        </div>
        <div>
          <h3 className="text-[17px] font-bold leading-tight text-[#B42332]">{title}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">{description}</p>
        </div>
      </header>
      <div className="p-[22px] max-sm:p-4">{children}</div>
    </section>
  );
}
