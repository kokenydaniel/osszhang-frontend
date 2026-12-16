'use client';

import { Download, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatBytes } from '@/utils/format-bytes';
import { attachmentScanMeta } from '@/utils/security';
import { AttachmentScanPill } from './attachment-scan-pill';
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
  const scanMeta = attachmentScanMeta(file.scanStatus);
  // A file still being checked, or rejected by the check, is not
  // downloadable; deleting it stays possible.
  const downloadBlocked = scanMeta !== null && !scanMeta.downloadable;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-[10px] border border-[#D9E2EF] bg-white px-4 py-2">
      <FileText size={16} className="shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-xs font-bold text-[#13233B]">{file.originalName}</p>
        <p className="break-words text-[0.65rem] text-[#5A6B84]">
          {formatBytes(file.sizeBytes)}
          {file.source === 'sumup' ? ' · SumUp import' : ''}
          {file.label ? ` · ${file.label}` : ''}
        </p>
        {scanMeta ? (
          <div className="mt-1 flex min-w-0">
            <AttachmentScanPill scanStatus={file.scanStatus} />
          </div>
        ) : null}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={
          downloadBlocked
            ? `Letöltés nem lehetséges: ${scanMeta.label.toLowerCase()}`
            : 'Letöltés'
        }
        title={downloadBlocked ? scanMeta.label : undefined}
        loading={downloading}
        disabled={disabled || downloading || downloadBlocked}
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
