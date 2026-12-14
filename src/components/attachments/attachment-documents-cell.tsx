'use client';

import { FileText } from 'lucide-react';

type AttachmentDocumentsCellProps = {
  count: number;
  enabled: boolean;
  onOpen: () => void;
};

export function AttachmentDocumentsCell({ count, enabled, onOpen }: AttachmentDocumentsCellProps) {
  if (!enabled) {
    return <span className="text-xs text-muted-foreground/50">—</span>;
  }

  if (count <= 0) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="inline-flex min-h-11 items-center px-2 text-xs font-bold text-[#6E6A82] underline-offset-2 hover:text-[#211D33] hover:underline"
      >
        Nincs
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap px-2 text-xs font-bold text-[#5748D6] underline-offset-2 hover:underline"
    >
      <FileText size={13} className="shrink-0" />
      <span className="tabular-nums">{count} fájl</span>
    </button>
  );
}
