/**
 * AI receipt extraction ("nyugta fotózása") API shapes.
 * Backend: POST /api/ai/receipts/extract (multipart `image`),
 * GET /api/ai/receipts/usage, POST /api/ai/receipts/{id}/attach.
 */

export type AiReceiptField = 'merchant' | 'date' | 'amount' | 'category';

export interface AiReceiptUsage {
  used: number;
  limit: number;
  remaining: number;
  model: string;
  configured: boolean;
}

export interface AiReceiptDuplicate {
  exists: boolean;
  message: string | null;
  matchedDate: string | null;
  matchedAmount: number | null;
}

export interface AiReceiptExtraction {
  receiptId: number;
  merchant: string | null;
  /** YYYY-MM-DD, null when the model could not read it. */
  date: string | null;
  amount: number | null;
  currency: string;
  categoryName: string | null;
  /** Household categories are name-keyed; there is no numeric id. */
  categoryId: number | null;
  confidence: Record<AiReceiptField, number>;
  uncertainFields: AiReceiptField[];
  duplicate: AiReceiptDuplicate;
  usage: AiReceiptUsage;
  model: string;
}

export interface AiReceiptAttachResult {
  receiptId: number;
  attachment: {
    id: number;
    originalName: string;
    mime: string | null;
    sizeBytes: number;
    scanStatus?: string | null;
    createdAt?: string | null;
  };
  attachedTo: { type: 'transaction' | 'ledgerEntry'; id: number };
}

/** Error body for 403/409/422/429/502/503 receipt responses. */
export interface AiReceiptError {
  message: string;
  code?: string;
  usage?: AiReceiptUsage;
}
