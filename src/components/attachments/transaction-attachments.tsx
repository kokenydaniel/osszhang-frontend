'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Paperclip, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { attachmentsClient } from '@/lib/api-client';
import { downloadAuthenticatedFile } from '@/helpers/download-blob';
import { StatusCodes } from '@/types/api';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { canUseFeature } from '@/helpers/check-access';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import type { FileAttachment } from '@/types/attachments';
import { AttachmentFileRow } from './attachment-file-row';

type TransactionAttachmentsProps = {
  transactionId: number;
  /** Reader/partial: list + download only, no upload or delete. */
  readOnly?: boolean;
};

/**
 * Receipt images attached to a plain budget item (e.g. saved from the
 * AI receipt flow). Mirrors LedgerEntryAttachments, which covers
 * költésnapló entries inside envelopes.
 */
export function TransactionAttachments({
  transactionId,
  readOnly = false,
}: TransactionAttachmentsProps) {
  const user = useAuthStore((s) => s.user);
  const { addNotification } = useNotificationStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<FileAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const enabled =
    isPlatformFeatureEnabled(user, 'enable_attachments') && canUseFeature(user, 'attachments');

  const refresh = useCallback(async () => {
    if (!enabled || transactionId <= 0) return;
    setLoading(true);
    try {
      const res = await attachmentsClient.listForTransaction(transactionId);
      if (res && res[0] === StatusCodes.Http200) {
        setFiles(res[1] ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [enabled, transactionId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !enabled || readOnly) return;
    setUploading(true);
    try {
      const res = await attachmentsClient.uploadToTransaction(transactionId, file);
      if (res && res[0] === StatusCodes.Http201) {
        await refresh();
      } else {
        addNotification('A feltöltés nem sikerült.', 'error');
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async (attachmentId: number) => {
    const res = await attachmentsClient.deleteAttachment(attachmentId);
    if (res && res[0] === StatusCodes.Http200) {
      setFiles((prev) => prev.filter((f) => f.id !== attachmentId));
    }
  };

  if (!enabled) return null;

  return (
    <div className="min-w-0 space-y-2 border-t border-[#D9E2EF] pt-3">
      <div className="flex items-center gap-1.5 text-xs font-bold text-[#13233B]">
        <Paperclip size={12} />
        Nyugta képe
      </div>
      {files.length === 0 && !loading ? (
        <p className="text-xs text-[#5A6B84]">Ehhez a tételhez még nincs nyugtakép csatolva.</p>
      ) : null}
      {files.map((file) => (
        <AttachmentFileRow
          key={file.id}
          file={file}
          disabled={loading || uploading || downloadingId !== null}
          downloading={downloadingId === file.id}
          onDownload={async () => {
            setDownloadingId(file.id);
            try {
              const ok = await downloadAuthenticatedFile(
                `attachments/${file.id}/download`,
                file.originalName,
              );
              if (!ok) addNotification('A letöltés nem sikerült.', 'error');
            } finally {
              setDownloadingId(null);
            }
          }}
          onDelete={readOnly ? undefined : () => void handleDelete(file.id)}
        />
      ))}
      {!readOnly ? (
        <>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            onChange={(e) => void handleUpload(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full text-xs sm:w-auto"
            loading={uploading}
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            <Upload size={12} />
            Nyugta feltöltése
          </Button>
        </>
      ) : null}
    </div>
  );
}
