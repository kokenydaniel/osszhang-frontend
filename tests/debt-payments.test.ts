import { describe, expect, it, vi } from 'vitest';
import { dedupeDebtInstallmentExpenses } from '@/calculations/budget';
import {
  buildDebtBudgetExpenses,
  parseDebtInstallmentId,
  parseDebtPaymentId,
} from '@/helpers/debt-budget';
import {
  buildCreateDebtPaymentPayload,
  buildUpdatePaymentPaidAtPayload,
  duplicateInstallmentPeriods,
  estimateDebtPaymentBreakdown,
  findNextDebtDue,
  findSuspectedDuplicateDebtPayments,
  duplicateInstallmentWarningKey,
  suspectedDuplicateWarningKey,
  isInstallmentPeriodPaid,
} from '@/helpers/debt-installment-payments';
import {
  DebtsClient,
  debtFromPaymentResult,
  paymentResultErrorMessage,
} from '@/lib/api-client/clients/debts-client';
import type { ApiClient } from '@/lib/api-client/api-client';
import type { CashTransaction } from '@/types';
import type { Debt } from '@/types/debts';

function debt(partial: Partial<Debt> = {}): Debt {
  return {
    id: 5,
    walletId: 1,
    name: 'Lakáshitel',
    targetAmount: 4_000_000,
    paidAmount: 1_000_000,
    annualInterestRate: 4.8,
    minimumPayment: 96_000,
    dueDay: 10,
    status: 'Van még',
    budgetSyncEnabled: true,
    budgetStartYear: 2026,
    budgetStartMonth: 1,
    paidInstallmentMonths: [],
    installmentPayments: [],
    ...partial,
  };
}

function tx(partial: Partial<CashTransaction>): CashTransaction {
  return {
    id: 42,
    walletId: 1,
    type: 'expense',
    description: 'Tétel',
    category: 'Hitel',
    amount: 96_000,
    dueDate: '2026-12-10',
    paidDate: '2026-12-03',
    isBudget: false,
    isReserve: false,
    ...partial,
  };
}

const installment = {
  id: '11',
  kind: 'installment' as const,
  period: '2026-12',
  paidAt: '2026-12-03',
  amount: 96_000,
  principalAmount: 84_000,
  interestAmount: 12_000,
  feeAmount: 0,
  source: 'debt_pay' as const,
};

const extra = {
  id: '12',
  kind: 'extra' as const,
  period: '2026-12',
  paidAt: '2026-12-20',
  amount: 200_000,
  principalAmount: 200_000,
  interestAmount: 0,
  feeAmount: 0,
  source: 'debt_pay' as const,
};

describe('debt payment breakdown estimate', () => {
  it('extra prepayment is all principal', () => {
    expect(estimateDebtPaymentBreakdown(debt(), 200_000, 'extra')).toEqual({
      principalAmount: 200_000,
      interestAmount: 0,
      feeAmount: 0,
    });
  });

  it('installment interest is remaining × rate / 12, rest is principal', () => {
    // Remaining 3 000 000 × 4.8% / 12 = 12 000.
    expect(estimateDebtPaymentBreakdown(debt(), 96_000, 'installment')).toEqual({
      principalAmount: 84_000,
      interestAmount: 12_000,
      feeAmount: 0,
    });
  });

  it('interest is capped at the payment amount', () => {
    const breakdown = estimateDebtPaymentBreakdown(debt(), 5_000, 'installment');
    expect(breakdown).toEqual({
      principalAmount: 0,
      interestAmount: 5_000,
      feeAmount: 0,
    });
  });
});

describe('buildDebtBudgetExpenses', () => {
  it('planned installment only while sync is on and nothing recorded', () => {
    const rows = buildDebtBudgetExpenses([debt()], 2026, 12, ['Hitel'], 'hitel');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'debt-installment-5-2026-12',
      amount: 96_000,
      dueDate: '2026-12-10',
      paidDate: null,
    });

    expect(
      buildDebtBudgetExpenses(
        [debt({ budgetSyncEnabled: false })],
        2026,
        12,
        ['Hitel'],
        'hitel',
      ),
    ).toEqual([]);
    expect(
      buildDebtBudgetExpenses(
        [debt({ paidAmount: 4_000_000 })],
        2026,
        12,
        ['Hitel'],
        'hitel',
      ),
    ).toEqual([]);
  });

  it('actual installment row carries the real amount and payment date', () => {
    const rows = buildDebtBudgetExpenses(
      [debt({ installmentPayments: [{ ...installment, amount: 91_500 }] })],
      2026,
      12,
      ['Hitel'],
      'hitel',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'debt-installment-5-2026-12',
      amount: 91_500,
      dueDate: '2026-12-10',
      paidDate: '2026-12-03',
    });
  });

  it('actual rows show even when repaid and sync is off; extra gets its own id', () => {
    const rows = buildDebtBudgetExpenses(
      [
        debt({
          paidAmount: 4_000_000,
          budgetSyncEnabled: false,
          installmentPayments: [installment, extra],
        }),
      ],
      2026,
      12,
      ['Hitel'],
      'hitel',
    );
    expect(rows.map((row) => row.id)).toEqual([
      'debt-installment-5-2026-12',
      'debt-payment-5-12',
    ]);
    expect(rows[1]).toMatchObject({
      description: 'Lakáshitel — előtörlesztés',
      amount: 200_000,
      dueDate: '2026-12-20',
      paidDate: '2026-12-20',
    });
  });

  it('an extra prepayment does not replace the planned installment', () => {
    const rows = buildDebtBudgetExpenses(
      [debt({ installmentPayments: [extra] })],
      2026,
      12,
      ['Hitel'],
      'hitel',
    );
    expect(rows.map((row) => row.id)).toEqual([
      'debt-payment-5-12',
      'debt-installment-5-2026-12',
    ]);
    expect(rows[1]?.paidDate).toBeNull();
    expect(isInstallmentPeriodPaid(debt({ installmentPayments: [extra] }), 2026, 12)).toBe(
      false,
    );
  });

  it('duplicate installments keep distinct ids, first one legacy', () => {
    const rows = buildDebtBudgetExpenses(
      [
        debt({
          installmentPayments: [
            installment,
            { ...installment, id: '13', source: 'budget' as const },
          ],
        }),
      ],
      2026,
      12,
      ['Hitel'],
      'hitel',
    );
    expect(rows.map((row) => row.id)).toEqual([
      'debt-installment-5-2026-12',
      'debt-installment-5-2026-12-13',
    ]);
    expect(parseDebtInstallmentId('debt-installment-5-2026-12')).toEqual({
      debtId: 5,
      year: 2026,
      month: 12,
      paymentId: null,
    });
    expect(parseDebtInstallmentId('debt-installment-5-2026-12-13')).toEqual({
      debtId: 5,
      year: 2026,
      month: 12,
      paymentId: '13',
    });
    expect(parseDebtPaymentId('debt-payment-5-12')).toEqual({
      debtId: 5,
      paymentId: '12',
    });
  });
});

describe('suspected duplicates', () => {
  it('flags a separate real budget expense for the same payment', () => {
    const real = tx({ description: 'Lakáshitel törlesztés' });
    const suspected = findSuspectedDuplicateDebtPayments(
      debt({ installmentPayments: [installment, extra] }),
      [real],
    );
    expect(suspected).toHaveLength(1);
    expect(suspected[0]?.payment.id).toBe('11');
    expect(suspected[0]?.transaction.id).toBe(42);
  });

  it('does not flag a different amount, month or unrelated expense', () => {
    const rows = [
      tx({ id: 1, description: 'Lakáshitel törlesztés', amount: 50_000 }),
      tx({
        id: 2,
        description: 'Lakáshitel törlesztés',
        dueDate: '2026-11-10',
        paidDate: '2026-11-03',
      }),
      tx({ id: 3, description: 'Élelmiszer', category: 'Élelmiszer' }),
      tx({
        id: 'debt-installment-5-2026-12',
        description: 'Lakáshitel — havi részlet',
      }),
    ];
    expect(
      findSuspectedDuplicateDebtPayments(debt({ installmentPayments: [installment] }), rows),
    ).toEqual([]);
  });

  it('duplicate installment periods are flagged, extras are not', () => {
    const duplicates = duplicateInstallmentPeriods(
      debt({
        installmentPayments: [
          installment,
          { ...installment, id: '13' },
          extra,
          { ...extra, id: '14' },
        ],
      }),
    );
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.period).toBe('2026-12');
    expect(duplicates[0]?.payments).toHaveLength(2);
  });

  it('dismissed warnings stay hidden without deleting either record', () => {
    const duplicate = { ...installment, id: '13' };
    const real = tx({ description: 'Lakáshitel törlesztés' });
    const dismissed = debt({
      installmentPayments: [installment, duplicate],
      dismissedDuplicateWarnings: [
        duplicateInstallmentWarningKey('2026-12', [installment, duplicate]),
        suspectedDuplicateWarningKey(installment, real.id),
      ],
    });
    expect(duplicateInstallmentPeriods(dismissed)).toEqual([]);
    expect(findSuspectedDuplicateDebtPayments(dismissed, [real])).toEqual([]);
    expect(dismissed.installmentPayments).toHaveLength(2);
  });

  it('dedupe drops the synthetic row, not the real expense, once', () => {
    const syntheticInstallment = tx({
      id: 'debt-installment-5-2026-12',
      description: 'Lakáshitel — havi részlet',
    });
    const syntheticExtra = tx({
      id: 'debt-payment-5-12',
      description: 'Lakáshitel — előtörlesztés',
      amount: 96_000,
      dueDate: '2026-12-20',
      paidDate: '2026-12-20',
    });
    const real = tx({ description: 'Lakáshitel törlesztés' });

    // One real leftover absorbs the installment only; the equal extra
    // prepayment is real money and stays.
    const deduped = dedupeDebtInstallmentExpenses([
      real,
      syntheticExtra,
      syntheticInstallment,
    ]);
    expect(deduped.map((row) => row.id)).toEqual([42, 'debt-payment-5-12']);
  });

  it('dedupe recognises an extra-payment duplicate too', () => {
    const syntheticExtra = tx({
      id: 'debt-payment-5-12',
      description: 'Lakáshitel — előtörlesztés',
      amount: 200_000,
      dueDate: '2026-12-20',
      paidDate: '2026-12-20',
    });
    const real = tx({
      description: 'Lakáshitel előtörlesztés',
      amount: 200_000,
      dueDate: '2026-12-20',
      paidDate: '2026-12-20',
    });
    expect(dedupeDebtInstallmentExpenses([real, syntheticExtra])).toEqual([real]);
    expect(dedupeDebtInstallmentExpenses([syntheticExtra])).toEqual([syntheticExtra]);
  });
});

describe('payment payloads', () => {
  it('create payload carries kind and breakdown', () => {
    expect(
      buildCreateDebtPaymentPayload({
        debt: debt(),
        year: 2026,
        month: 12,
        paidAt: '2026-12-03',
        amount: 96_000,
        kind: 'installment',
      }),
    ).toEqual({
      period: '2026-12',
      paidAt: '2026-12-03',
      amount: 96_000,
      kind: 'installment',
      principalAmount: 84_000,
      interestAmount: 12_000,
      feeAmount: 0,
    });
  });

  it('paid-date update resends the whole record unchanged otherwise', () => {
    expect(
      buildUpdatePaymentPaidAtPayload(debt(), { ...extra, note: 'Bónusz' }, '2026-12-21'),
    ).toEqual({
      period: '2026-12',
      paidAt: '2026-12-21',
      amount: 200_000,
      kind: 'extra',
      principalAmount: 200_000,
      interestAmount: 0,
      feeAmount: 0,
      note: 'Bónusz',
    });
  });
});

describe('next due', () => {
  it('settled current month rolls to next month, unpaid stays overdue', () => {
    expect(
      findNextDebtDue([debt({ installmentPayments: [installment] })], '2026-12-16'),
    ).toMatchObject({ dueDate: '2027-01-10', overdue: false });
    expect(findNextDebtDue([debt()], '2026-12-16')).toMatchObject({
      dueDate: '2026-12-10',
      overdue: true,
      amount: 96_000,
    });
    // An extra prepayment does not settle the month.
    expect(
      findNextDebtDue([debt({ installmentPayments: [extra] })], '2026-12-05'),
    ).toMatchObject({ dueDate: '2026-12-10', overdue: false });
  });
});

describe('debts client payment endpoints', () => {
  function fakeClient(handlers: {
    postJson?: ReturnType<typeof vi.fn>;
    patchJson?: ReturnType<typeof vi.fn>;
    deleteJson?: ReturnType<typeof vi.fn>;
  }) {
    const apiClient = {
      postJson: handlers.postJson ?? vi.fn(),
      patchJson: handlers.patchJson ?? vi.fn(),
      deleteJson: handlers.deleteJson ?? vi.fn(),
      response: (status: string, body: unknown) => [status, body],
    } as unknown as ApiClient;
    return new DebtsClient(apiClient);
  }

  const payload = {
    period: '2026-12',
    paidAt: '2026-12-03',
    amount: 96_000,
    kind: 'installment' as const,
    principalAmount: 84_000,
    interestAmount: 12_000,
    feeAmount: 0,
  };

  it('POST debts/{id}/payments with the payload, returns the debt', async () => {
    const postJson = vi.fn().mockResolvedValue(['201', debt()]);
    const client = fakeClient({ postJson });
    const result = await client.createPayment(5, payload);
    expect(postJson).toHaveBeenCalledWith('debts/5/payments', payload);
    expect(debtFromPaymentResult(result)?.id).toBe(5);
  });

  it('PATCH and DELETE hit the payment endpoint and return the debt', async () => {
    const patchJson = vi.fn().mockResolvedValue(['200', debt()]);
    const deleteJson = vi.fn().mockResolvedValue(['200', debt()]);
    const client = fakeClient({ patchJson, deleteJson });

    const updated = await client.updatePayment(5, '11', { paidAt: '2026-12-04' });
    expect(patchJson).toHaveBeenCalledWith('debts/5/payments/11', {
      paidAt: '2026-12-04',
    });
    expect(debtFromPaymentResult(updated)?.id).toBe(5);

    const deleted = await client.deletePayment(5, '11');
    expect(deleteJson).toHaveBeenCalledWith('debts/5/payments/11');
    expect(debtFromPaymentResult(deleted)?.id).toBe(5);
  });

  it('409 duplicate installment surfaces the backend message', async () => {
    const postJson = vi
      .fn()
      .mockResolvedValue([
        '409',
        { message: 'Erre a hónapra már van rögzített részlet.' },
      ]);
    const client = fakeClient({ postJson });
    const result = await client.createPayment(5, payload);
    expect(result[0]).toBe('409');
    expect(debtFromPaymentResult(result)).toBeNull();
    expect(paymentResultErrorMessage(result)).toBe(
      'Erre a hónapra már van rögzített részlet.',
    );
  });
});
