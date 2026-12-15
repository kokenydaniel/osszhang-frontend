'use client';

import { Clock3, History, ShieldCheck, ShieldX } from 'lucide-react';
import { StatusPill } from '@/components/design/StatusPill';
import { attachmentScanMeta } from '@/utils/security';
import type { AttachmentScanStatus } from '@/types/attachments';

const ICONS = {
  pending_scan: Clock3,
  scanned: ShieldCheck,
  rejected: ShieldX,
  legacy_unscanned: History,
} as const;

/**
 * Scan-state pill shown next to every attachment. Renders nothing when the
 * backend does not send `scanStatus` yet, so the UI never claims a check
 * that did not happen.
 */
export function AttachmentScanPill({
  scanStatus,
}: {
  scanStatus?: AttachmentScanStatus | string | null;
}) {
  const meta = attachmentScanMeta(scanStatus);
  if (!meta || !scanStatus) return null;
  const Icon = ICONS[scanStatus as keyof typeof ICONS] ?? History;
  return (
    <StatusPill status={meta.tone} className="max-w-full">
      <Icon size={12} strokeWidth={2.3} aria-hidden />
      {meta.label}
    </StatusPill>
  );
}
