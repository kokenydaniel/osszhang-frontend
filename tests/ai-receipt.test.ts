import { describe, expect, it } from 'vitest';
import {
  aiReceiptErrorMessage,
  defaultReceiptDestination,
  findNewLedgerEntryId,
  normalizeAiReceiptExtraction,
  normalizeAiReceiptUsage,
  validateAiReceiptFile,
} from '@/helpers/ai-receipt';
import type { CashTransaction } from '@/types';

function frame(id: number, category: string, description: string): CashTransaction {
  return {
    id,
    type: 'expense',
    description,
    category,
    amount: 80000,
    dueDate: '2026-12-01',
    paidDate: null,
    isBudget: true,
    subItems: [],
  };
}

describe('AI receipt extraction normalisation', () => {
  it('keeps merchant/date/amount/category and the uncertain fields', () => {
    const result = normalizeAiReceiptExtraction({
      receiptId: 42,
      merchant: ' Teszt Bolt ',
      date: '2026-12-14',
      amount: 12990,
      currency: 'huf',
      categoryName: 'Élelmiszer',
      categoryId: null,
      confidence: { merchant: 0.95, date: 0.5, amount: 0.99, category: 0.6 },
      uncertainFields: ['date', 'category'],
      duplicate: {
        exists: true,
        message: 'Lehet, hogy ez a tétel már szerepel.',
        matchedDate: '2026-12-14',
        matchedAmount: 12990,
      },
      usage: { used: 1, limit: 100, remaining: 99, model: 'gpt-6-luna', configured: true },
      model: 'gpt-6-luna',
    });
    expect(result).not.toBeNull();
    expect(result?.receiptId).toBe(42);
    expect(result?.merchant).toBe('Teszt Bolt');
    expect(result?.date).toBe('2026-12-14');
    expect(result?.amount).toBe(12990);
    expect(result?.currency).toBe('HUF');
    expect(result?.categoryName).toBe('Élelmiszer');
    expect(result?.uncertainFields).toEqual(['date', 'category']);
    expect(result?.duplicate.exists).toBe(true);
    expect(result?.usage).toEqual({
      used: 1,
      limit: 100,
      remaining: 99,
      model: 'gpt-6-luna',
      configured: true,
    });
  });

  it('nulls unreadable fields instead of guessing and marks them uncertain', () => {
    const result = normalizeAiReceiptExtraction({
      receiptId: 7,
      merchant: null,
      date: 'nem-dátum',
      amount: null,
      categoryName: '',
      confidence: { merchant: 0, date: 0, amount: 0, category: 0 },
    });
    expect(result?.merchant).toBeNull();
    expect(result?.date).toBeNull();
    expect(result?.amount).toBeNull();
    expect(result?.categoryName).toBeNull();
    expect(result?.uncertainFields).toEqual(['merchant', 'date', 'amount', 'category']);
    expect(result?.duplicate.exists).toBe(false);
  });

  it('rejects payloads without a receipt id', () => {
    expect(normalizeAiReceiptExtraction(null)).toBeNull();
    expect(normalizeAiReceiptExtraction({ merchant: 'Bolt' })).toBeNull();
    expect(normalizeAiReceiptExtraction({ receiptId: 0 })).toBeNull();
  });
});

describe('AI receipt usage and errors', () => {
  it('normalises usage and derives remaining when absent', () => {
    expect(normalizeAiReceiptUsage({ used: 3, limit: 100 })).toEqual({
      used: 3,
      limit: 100,
      remaining: 97,
      model: '',
      configured: true,
    });
    expect(normalizeAiReceiptUsage({ used: 'x' })).toBeNull();
  });

  it('keeps the backend message and usage on the monthly limit', () => {
    const error = aiReceiptErrorMessage('429', {
      message: 'Elérted a havi AI nyugta limitet (100/100).',
      code: 'AI_RECEIPT_MONTHLY_LIMIT_EXCEEDED',
      usage: { used: 100, limit: 100, remaining: 0, model: 'm', configured: true },
    });
    expect(error.message).toContain('100/100');
    expect(error.usage?.remaining).toBe(0);
  });

  it('falls back to plain Hungarian per status', () => {
    expect(aiReceiptErrorMessage('503', null).message).toContain('nincs beállítva');
    expect(aiReceiptErrorMessage('422', null).message).toContain('JPG');
    expect(aiReceiptErrorMessage('403', null).message).toContain('jogosultság');
  });
});

describe('AI receipt save destination', () => {
  const frames = [frame(1, 'Élelmiszer', 'Kaja'), frame(2, 'Közlekedés', 'Üzemanyag')];

  it('defaults to the envelope of the extracted category, accents ignored', () => {
    expect(defaultReceiptDestination(frames, 'Élelmiszer')).toBe('1');
    expect(defaultReceiptDestination(frames, 'elelmiszer')).toBe('1');
    expect(defaultReceiptDestination(frames, 'Közlekedés')).toBe('2');
  });

  it('falls back to a new expense item without a matching envelope', () => {
    expect(defaultReceiptDestination(frames, 'Szórakozás')).toBe('new');
    expect(defaultReceiptDestination(frames, null)).toBe('new');
    expect(defaultReceiptDestination([], 'Élelmiszer')).toBe('new');
  });

  it('finds the ledger entry created by the save for the image attach', () => {
    const before = new Set([10, 11]);
    const after = [
      { id: 10, date: '2026-12-01', amount: -1000, reason: 'Régi' },
      { id: 12, date: '2026-12-15', amount: -3947, reason: 'Bolt' },
      { id: 11, date: '2026-12-02', amount: -2000, reason: 'Régi 2' },
    ];
    expect(findNewLedgerEntryId(before, after)).toBe(12);
    expect(findNewLedgerEntryId(before, after.slice(0, 1))).toBeNull();
    expect(findNewLedgerEntryId(before, undefined)).toBeNull();
  });
});

describe('AI receipt file validation', () => {
  it('accepts jpeg/png/webp photos up to 8 MB', () => {
    expect(validateAiReceiptFile(new File(['x'], 'nyugta.jpg', { type: 'image/jpeg' }))).toBeNull();
    expect(validateAiReceiptFile(new File(['x'], 'nyugta.png', { type: 'image/png' }))).toBeNull();
  });

  it('rejects PDFs and oversized images before any upload', () => {
    expect(
      validateAiReceiptFile(new File(['x'], 'nyugta.pdf', { type: 'application/pdf' })),
    ).toContain('JPG');
    const big = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'nagy.jpg', {
      type: 'image/jpeg',
    });
    expect(validateAiReceiptFile(big)).toContain('8 MB');
  });
});
