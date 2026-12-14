'use client';

import { Download, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatBytes } from '@/utils/format-bytes';
import type { FileAttachment } from '@/types/attachments';

type AttachmentFileRowProps = {
  file: FileAttachment & { source?: string; label?: string | null };
  onDownload: () => void;
  onDelete?: () => void;
  disabled?: boolean;
  downloading?: boolean;
};

export function AttachmentFileRow({
  file,
  onDownload,
  onDelete,
  disabled,
  downloading = false,
}: AttachmentFileRowProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-[10px] border border-[#E6E3F2] bg-white px-4 py-2">
      <FileText size={16} className="shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-[#211D33]">{file.originalName}</p>
        <p className="break-words text-[0.65rem] text-[#6E6A82]">
          {formatBytes(file.sizeBytes)}
          {file.source === 'sumup' ? ' · SumUp import' : ''}
          {file.label ? ` · ${file.label}` : ''}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Letöltés"
        loading={downloading}
        disabled={disabled || downloading}
        onClick={onDownload}
      >
        <Download size={14} />
      </Button>
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-destructive"
          aria-label="Törlés"
          disabled={disabled}
          onClick={onDelete}
        >
          <Trash2 size={14} />
        </Button>
      ) : null}
    </div>
  );
}
