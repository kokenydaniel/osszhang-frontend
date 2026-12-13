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
    <section aria-label="Veszélyzóna" className="mt-4 rounded-xl border-2 border-destructive/50 bg-gradient-to-br from-destructive/[0.07] via-card to-card overflow-hidden shadow-sm">
      <header className="flex items-start gap-3 px-4 py-4 sm:px-5 border-b border-destructive/30 bg-destructive/[0.05]">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
          <Trash2 size={16} strokeWidth={2.2} />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-destructive">{title}</h3>
          <p className="text-sm text-foreground/80 mt-1 leading-relaxed">{description}</p>
        </div>
      </header>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}
