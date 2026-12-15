import type {
  AiReceiptError,
  AiReceiptExtraction,
  AiReceiptField,
  AiReceiptUsage,
} from '@/types/ai-receipt';
import type { CashTransaction, LedgerEntry } from '@/types/budget';

/**
 * Pure glue for the AI receipt flow: defensive normalisation of the
 * backend payloads, the default save destination, and finding the
 * ledger entry a save just created. No fetching here — that is
 * AiReceiptClient's job.
 */

export const AI_RECEIPT_FIELDS: AiReceiptField[] = ['merchant', 'date', 'amount', 'category'];

/** Client-side mirror of the backend upload cap (~8 MB, jpeg/png/webp). */
export const AI_RECEIPT_MAX_BYTES = 8 * 1024 * 1024;
export const AI_RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export function normalizeAiReceiptUsage(raw: unknown): AiReceiptUsage | null {
  if (!isRecord(raw)) return null;
  const used = toFiniteNumber(raw.used);
  const limit = toFiniteNumber(raw.limit);
  if (used === null || limit === null) return null;
  const remaining = toFiniteNumber(raw.remaining);
  return {
    used: Math.max(0, Math.round(used)),
    limit: Math.max(0, Math.round(limit)),
    remaining: Math.max(0, Math.round(remaining ?? limit - used)),
    model: toTrimmedString(raw.model) ?? '',
    configured: raw.configured !== false,
  };
}

export function normalizeAiReceiptExtraction(raw: unknown): AiReceiptExtraction | null {
  if (!isRecord(raw)) return null;
  const receiptId = toFiniteNumber(raw.receiptId);
  if (receiptId === null || receiptId <= 0) return null;

  const rawConfidence = isRecord(raw.confidence) ? raw.confidence : {};
  const confidence = Object.fromEntries(
    AI_RECEIPT_FIELDS.map((field) => {
      const value = toFiniteNumber(rawConfidence[field]);
      return [field, value === null ? 0 : Math.min(1, Math.max(0, value))];
    }),
  ) as Record<AiReceiptField, number>;

  const rawUncertain: unknown = raw.uncertainFields;
  const uncertainFields = Array.isArray(rawUncertain)
    ? AI_RECEIPT_FIELDS.filter((field) => rawUncertain.includes(field))
    : AI_RECEIPT_FIELDS.filter((field) => confidence[field] < 0.8);

  const rawDuplicate = isRecord(raw.duplicate) ? raw.duplicate : {};
  const date = toTrimmedString(raw.date);
  const amount = toFiniteNumber(raw.amount);

  return {
    receiptId: Math.round(receiptId),
    merchant: toTrimmedString(raw.merchant),
    date: date !== null && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    amount: amount !== null && amount > 0 ? amount : null,
    currency: (toTrimmedString(raw.currency) ?? 'HUF').toUpperCase(),
    categoryName: toTrimmedString(raw.categoryName),
    categoryId: toFiniteNumber(raw.categoryId),
    confidence,
    uncertainFields,
    duplicate: {
      exists: rawDuplicate.exists === true,
      message: toTrimmedString(rawDuplicate.message),
      matchedDate: toTrimmedString(rawDuplicate.matchedDate),
      matchedAmount: toFiniteNumber(rawDuplicate.matchedAmount),
    },
    usage: normalizeAiReceiptUsage(raw.usage) ?? {
      used: 0,
      limit: 0,
      remaining: 0,
      model: '',
      configured: true,
    },
    model: toTrimmedString(raw.model) ?? '',
  };
}

export function normalizeAiReceiptError(raw: unknown, fallback: string): AiReceiptError {
  if (!isRecord(raw)) return { message: fallback };
  const usage = normalizeAiReceiptUsage(raw.usage);
  return {
    message: toTrimmedString(raw.message) ?? fallback,
    ...(toTrimmedString(raw.code) ? { code: toTrimmedString(raw.code)! } : {}),
    ...(usage ? { usage } : {}),
  };
}

/** Plain-Hungarian message per failure status; backend text wins when present. */
export function aiReceiptErrorMessage(status: string, raw: unknown): AiReceiptError {
  const fallback =
    status === '429'
      ? 'Elérted a havi AI nyugta limitet. Próbáld újra a következő hónapban.'
      : status === '503'
        ? 'Az AI nyugta nincs beállítva.'
        : status === '403'
          ? 'Ehhez nincs jogosultságod, vagy a csomagod nem tartalmazza az AI nyugtát.'
          : status === '422'
            ? 'A kép nem feldolgozható. JPG, PNG vagy WebP képet tölts fel, legfeljebb 8 MB méretben.'
            : status === '409'
              ? 'Ez a nyugtakép már egy másik tételhez van csatolva.'
              : 'Az AI nyugta beolvasása nem sikerült. Próbáld újra később.';
  return normalizeAiReceiptError(raw, fallback);
}

export function validateAiReceiptFile(file: File): string | null {
  const typeOk = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
  const nameOk = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!typeOk && !nameOk) {
    return 'Csak JPG, PNG vagy WebP kép tölthető fel.';
  }
  if (file.size > AI_RECEIPT_MAX_BYTES) {
    return 'A kép túl nagy: legfeljebb 8 MB lehet.';
  }
  if (file.size === 0) {
    return 'A kiválasztott kép üres.';
  }
  return null;
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Where a receipt should land by default: the envelope ("keret") whose
 * category matches the extracted category — that is where manual
 * költésnapló entries for the same spending already live. No match
 * means a brand-new expense item ('new').
 */
export function defaultReceiptDestination(
  frames: CashTransaction[],
  categoryName: string | null,
): string {
  if (!categoryName) return 'new';
  const needle = normalizeName(categoryName);
  const match = frames.find((frame) => normalizeName(frame.category) === needle);
  return match ? String(match.id) : 'new';
}

/** The ledger entry created by a save: the one that was not there before. */
export function findNewLedgerEntryId(
  beforeIds: ReadonlySet<number>,
  subItems: LedgerEntry[] | undefined,
): number | null {
  if (!subItems || subItems.length === 0) return null;
  const created = subItems.filter((item) => !beforeIds.has(item.id));
  if (created.length > 0) {
    return created.reduce((max, item) => Math.max(max, item.id), created[0].id);
  }
  return null;
}
