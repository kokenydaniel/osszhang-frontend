export type AttachmentScanStatus =
  | 'pending_scan'
  | 'scanned'
  | 'rejected'
  | 'legacy_unscanned';

export type FileAttachment = {
  id: number;
  originalName: string;
  mime: string | null;
  sizeBytes: number;
  createdAt: string | null;
  /**
   * Virus-scan state from the backend. Absent on older backends; the UI
   * shows no pill then instead of guessing.
   */
  scanStatus?: AttachmentScanStatus | null;
};

export type BusinessDocumentType =
  | 'bank_statement'
  | 'sumup_report'
  | 'barion_report'
  | 'market_receipt'
  | 'other';

export type BusinessDocument = FileAttachment & {
  year: number;
  month: number;
  documentType: BusinessDocumentType;
  businessOrderId: number | null;
  label: string | null;
  source?: 'manual' | 'sumup' | string;
  importKey?: string | null;
};
