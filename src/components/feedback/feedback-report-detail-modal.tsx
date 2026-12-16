'use client';

import { useEffect, useState } from 'react';
import { Download, MessageSquareWarning } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/design';
import { downloadAuthenticatedFile } from '@/helpers/download-blob';
import {
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_LABELS,
  feedbackCategoryLabel,
  feedbackUserStatusLabel,
  type FeedbackStatus,
} from '@/config/feedback';
import type { FeedbackReport, FeedbackReportAttachment } from '@/types/feedback';
import { formatBytes } from '@/utils/format-bytes';
import { formatDisplayName } from '@/utils/person-name';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { AttachmentScanPill } from '@/components/attachments/attachment-scan-pill';
import { attachmentScanMeta } from '@/utils/security';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';

type FeedbackReportDetailModalProps = {
  isOpen: boolean;
  onClose: () => void;
  report: FeedbackReport | null;
  mode: 'admin' | 'user';
  loading?: boolean;
  onStatusChange?: (status: FeedbackStatus) => Promise<boolean>;
  onSendReply: (body: string) => Promise<boolean>;
  attachmentDownloadPath: (reportId: number, file: FeedbackReportAttachment) => string;
};

export function FeedbackReportDetailModal({
  isOpen,
  onClose,
  report,
  mode,
  loading = false,
  onStatusChange,
  onSendReply,
  attachmentDownloadPath,
}: FeedbackReportDetailModalProps) {
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) setReply('');
  }, [isOpen, report?.id]);

  if (!report) return null;

  const handleDownload = async (file: FeedbackReportAttachment) => {
    const name = file.originalName ?? 'csatolmany';
    const key = `${report.id}-${file.id}`;
    setDownloadingKey(key);
    try {
      await downloadAuthenticatedFile(attachmentDownloadPath(report.id, file), name);
    } finally {
      setDownloadingKey(null);
    }
  };

  const submitReply = async () => {
    const trimmed = reply.trim();
    if (trimmed.length < 2) return;
    setSending(true);
    try {
      const ok = await onSendReply(trimmed);
      if (ok) setReply('');
    } finally {
      setSending(false);
    }
  };

  const statusLabel =
    mode === 'user'
      ? feedbackUserStatusLabel(report.status, report.hasUnreadReply)
      : FEEDBACK_STATUS_LABELS[report.status];

  const statusTone =
    report.status === 'resolved'
      ? 'success'
      : report.hasUnreadReply || report.status === 'new'
        ? 'warning'
        : report.status === 'replied'
          ? 'info'
          : 'neutral';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={report.subject?.trim() || 'Bejelentés'}
      icon={<MessageSquareWarning size={18} />}
      description={feedbackCategoryLabel(report.category)}
      size="lg"
      contentKey={report.id}
    >
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={statusTone} size="xs">
            {statusLabel}
          </StatusPill>
          {report.createdAt ? (
            <span className="text-xs text-muted-foreground">
              {new Date(report.createdAt).toLocaleString('hu-HU')}
            </span>
          ) : null}
          {mode === 'admin' && report.user ? (
            <span className="text-xs text-muted-foreground">
              {formatDisplayName(report.user.firstName, report.user.lastName) || report.user.username}
              {report.household?.name ? ` · ${report.household.name}` : ''}
            </span>
          ) : null}
        </div>

        {mode === 'admin' ? (
          <label className="flex flex-wrap items-center gap-2 text-[13px] leading-snug">
            <span className="font-bold text-[#5A6B84]">Státusz:</span>
            <NativeSelect
              size="sm" wrapperClassName="w-auto"
              value={report.status}
              disabled={loading}
              onChange={(e) => {
                const next = e.target.value as FeedbackStatus;
                void onStatusChange?.(next);
              }}
            >
              {FEEDBACK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {FEEDBACK_STATUS_LABELS[s]}
                </option>
              ))}
            </NativeSelect>
          </label>
        ) : null}

        <div className="rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4 space-y-1.5">
          <p className="text-xs font-bold text-[#5A6B84]">
            {mode === 'admin' ? 'Eredeti bejelentés' : 'Te írtad'}
          </p>
          <p className="whitespace-pre-wrap break-words leading-relaxed">{report.message}</p>
        </div>

        {report.messages.map((msg) => (
          <div
            key={msg.id}
            className={
              msg.author === 'admin'
                ? 'rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-4 ml-0 mr-4 max-sm:mr-0'
                : 'rounded-[10px] border border-[#D9E2EF] bg-white p-4 ml-4 mr-0 max-sm:ml-0'
            }
          >
            <p className="text-xs font-bold text-[#5A6B84] mb-1">
              {msg.author === 'admin'
                ? 'Válasz a PenzPilot csapattól'
                : mode === 'admin'
                  ? 'Felhasználó pontosítása'
                  : 'Te pontosítottál'}
              {msg.createdAt ? ` · ${new Date(msg.createdAt).toLocaleString('hu-HU')}` : ''}
            </p>
            <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.body}</p>
          </div>
        ))}

        {report.pageUrl ? (
          <p className="text-xs">
            <span className="text-muted-foreground">Oldal: </span>
            <a href={report.pageUrl} className="text-primary hover:underline break-all" target="_blank" rel="noreferrer">
              {report.pageUrl}
            </a>
          </p>
        ) : null}

        {report.attachments.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-bold leading-snug text-[#5A6B84]">Csatolmányok</p>
            {report.attachments.map((file) => {
              const key = `${report.id}-${file.id}`;
              const path = attachmentDownloadPath(report.id, file);
              const scanMeta = attachmentScanMeta(file.scanStatus);
              const downloadBlocked = scanMeta !== null && !scanMeta.downloadable;
              if (!path) {
                return (
                  <div key={key} className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="min-w-0 break-words text-xs text-muted-foreground">
                      {file.originalName ?? 'fájl'} ({formatBytes(file.sizeBytes)})
                    </p>
                    <AttachmentScanPill scanStatus={file.scanStatus} />
                  </div>
                );
              }
              return (
                <div key={key} className="flex min-w-0 flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11 min-w-0 justify-start px-2.5 text-[13px]"
                    loading={downloadingKey === key}
                    disabled={downloadingKey !== null || downloadBlocked}
                    title={downloadBlocked ? scanMeta.label : undefined}
                    onClick={() => void handleDownload(file)}
                  >
                    <Download size={16} />
                    <span className="min-w-0 truncate">
                      {file.originalName ?? 'fájl'} ({formatBytes(file.sizeBytes)})
                    </span>
                  </Button>
                  <AttachmentScanPill scanStatus={file.scanStatus} />
                </div>
              );
            })}
          </div>
        ) : null}

        {report.status !== 'resolved' ? (
          <div className="border-t border-[#D9E2EF] pt-3.5 space-y-2.5">
            <label className="block text-xs font-bold leading-snug text-[#13233B]">
              {mode === 'admin' ? 'Válasz a felhasználónak' : 'Pontosítás / kiegészítés'}
            </label>
            <Textarea
              className="min-h-[88px] resize-y"
              placeholder={
                mode === 'admin'
                  ? 'Írd meg a választ — a felhasználó a Visszajelzés oldalon látja.'
                  : 'Ha kell, írj további részleteket…'
              }
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              disabled={sending || loading}
            />
            <ModalFormFooter
              onCancel={onClose}
              cancelLabel="Bezárás"
              submitLabel={mode === 'admin' ? 'Válasz küldése' : 'Üzenet küldése'}
              loadingLabel="Küldés…"
              submitType="button"
              loading={sending}
              submitDisabled={reply.trim().length < 2 || loading}
              onSubmit={() => void submitReply()}
            />
          </div>
        ) : (
          <p className="text-xs text-[#5A6B84] border-t border-[#D9E2EF] pt-3.5">
            Ez a bejelentés le van zárva. Új üzenet nem küldhető.
          </p>
        )}
      </div>
    </Modal>
  );
}
