import { describe, expect, it } from 'vitest';
import {
  computeDashboardMoneyWaterfall,
  dashboardBalanceSource,
  withDashboardBankBalance,
} from '@/helpers/dashboard-calculations';
import type { CashTransaction, UtilityBill } from '@/types';
import type { BankSyncStatus } from '@/types/bank';

const rates = { HUF: 1 };

function tx(partial: Partial<CashTransaction>): CashTransaction {
  return {
    id: 1,
    type: 'expense',
    description: 'Tétel',
    category: 'Egyéb',
    amount: 0,
    dueDate: '2026-12-10',
    paidDate: '2026-12-10',
    ...partial,
  };
}

function bill(partial: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Villany',
    total: 0,
    dueDate: '2026-12-10',
    paidDate: '2026-12-10',
    ...partial,
  } as UtilityBill;
}

describe('computeDashboardMoneyWaterfall', () => {
  it('ties derived opening + income - buckets to the current balance exactly', () => {
    const debtInstallment = tx({
      id: 'debt-installment-7-2026-12',
      description: 'Lakáshitel — havi részlet',
      category: 'Hitel',
      amount: 120_000,
    });
    const result = computeDashboardMoneyWaterfall({
      currentBalance: 300_000,
      incomes: [
        tx({ id: 10, type: 'income', category: 'Fizetés', amount: 650_000 }),
        tx({ id: 11, type: 'income', category: 'Fizetés', amount: 50_000, paidDate: null }),
      ],
      expenses: [
        // Paid category expenses.
        tx({ id: 20, category: 'Lakhatás', amount: 180_000 }),
        tx({ id: 21, category: 'Közlekedés', amount: 30_000 }),
        // Unpaid: still payable, not an outflow bucket.
        tx({ id: 22, category: 'Lakhatás', amount: 40_000, paidDate: null }),
        // Envelope: költésnapló spending only, never also its category.
        tx({
          id: 23,
          category: 'Élelmiszer',
          amount: 100_000,
          isBudget: true,
          paidDate: null,
          subItems: [
            { amount: -60_000 },
            { amount: -25_000 },
            { amount: 5_000 },
          ] as CashTransaction['subItems'],
        }),
        // Savings goal: net deposits are set aside, not a category expense.
        tx({
          id: 'goal-3',
          category: 'Megtakarítás',
          amount: 50_000,
          isSavingsGoal: true,
          paidDate: null,
          subItems: [{ amount: 50_000 }] as CashTransaction['subItems'],
        }),
        // Virtual installment duplicated by a real recorded payment:
        // counted once, as törlesztés.
        debtInstallment,
        tx({
          id: 24,
          description: 'Lakáshitel törlesztés',
          category: 'Hitel',
          amount: 120_000,
        }),
      ],
      reserves: [
        tx({ id: 30, isReserve: true, amount: 20_000 }),
        tx({ id: 31, isReserve: true, amount: 15_000, paidDate: null }),
      ],
      bills: [bill({ total: 45_000 }), bill({ id: 2, total: 10_000, paidDate: null })],
      getBillPaidPortion: (b) => (b.paidDate ? b.total : 0),
      debtInstallments: [debtInstallment],
      stillPayable: 90_000,
      reservesTotal: 35_000,
      exchangeRates: rates,
    });

    expect(result.incomeReceived).toBe(650_000);
    expect(result.buckets).toEqual([
      { id: 'category:Lakhatás', label: 'Lakhatás', amount: 180_000 },
      { id: 'debts', label: 'Törlesztések', amount: 120_000 },
      { id: 'frames', label: 'Keretekből költve', amount: 80_000 },
      {
        id: 'set-aside',
        label: 'Tartalékba és célokra félretéve',
        amount: 70_000, // 50 000 goal + 20 000 paid reserve; unpaid reserve excluded
      },
      { id: 'utilities', label: 'Rezsi számlák', amount: 45_000 },
      { id: 'category:Közlekedés', label: 'Közlekedés', amount: 30_000 },
    ]);
    expect(result.totalOutflows).toBe(525_000);
    // Derived opening, labelled as such in the UI: 300k - 650k + 525k.
    expect(result.derivedOpening).toBe(175_000);
    expect(
      result.derivedOpening + result.incomeReceived - result.totalOutflows,
    ).toBe(result.currentBalance);
    expect(result.stillSpendable).toBe(300_000 - 90_000 - 35_000);
  });

  it('keeps top 5 categories and sums the rest so nothing is lost', () => {
    const expenses = [60, 50, 40, 30, 20, 10, 5].map((amount, index) =>
      tx({ id: index + 1, category: `Kat${index + 1}`, amount: amount * 1000 }),
    );
    const result = computeDashboardMoneyWaterfall({
      currentBalance: 0,
      incomes: [],
      expenses,
      reserves: [],
      bills: [],
      getBillPaidPortion: () => 0,
      stillPayable: 0,
      reservesTotal: 0,
      exchangeRates: rates,
    });

    expect(result.buckets.map((bucket) => bucket.label)).toEqual([
      'Kat1',
      'Kat2',
      'Kat3',
      'Kat4',
      'Kat5',
      'Egyéb kategóriák',
    ]);
    expect(result.buckets.at(-1)?.amount).toBe(15_000);
    expect(result.totalOutflows).toBe(215_000);
    expect(result.derivedOpening).toBe(215_000);
  });

  it('handles net money back (goal withdrawal) without breaking the identity', () => {
    const result = computeDashboardMoneyWaterfall({
      currentBalance: 100_000,
      incomes: [],
      expenses: [
        tx({
          id: 'goal-1',
          category: 'Megtakarítás',
          amount: 0,
          isSavingsGoal: true,
          paidDate: null,
          subItems: [{ amount: -40_000 }] as CashTransaction['subItems'],
        }),
      ],
      reserves: [],
      bills: [],
      getBillPaidPortion: () => 0,
      stillPayable: 0,
      reservesTotal: 0,
      exchangeRates: rates,
    });

    expect(result.buckets).toEqual([
      {
        id: 'set-aside',
        label: 'Tartalékba és célokra félretéve',
        amount: -40_000,
      },
    ]);
    expect(result.derivedOpening).toBe(60_000);
  });
});

function bankStatus(partial: Partial<BankSyncStatus>): BankSyncStatus {
  return {
    status: 'disconnected',
    configured: true,
    redirectUrl: '',
    setupSteps: [],
    connection: null,
    ...partial,
  };
}

describe('dashboardBalanceSource', () => {
  it('never claims disconnected while loading or after a failed load', () => {
    const loading = dashboardBalanceSource({ status: null, loading: true }, 100_000);
    expect(loading.kind).toBe('loading');
    expect(loading.hint).not.toContain('nincs összekötve');

    const unknown = dashboardBalanceSource({ status: null, loading: false }, 100_000);
    expect(unknown.kind).toBe('unknown');
    expect(unknown.hint).not.toContain('nincs összekötve');
    expect(unknown.effectiveBalance).toBe(100_000);
  });

  it('uses the bank balance and dynamic bank name when connected', () => {
    const source = dashboardBalanceSource(
      {
        status: bankStatus({
          status: 'connected',
          connection: {
            aspspName: 'Teszt Bank',
            consentValidUntil: null,
            lastSyncedAt: '2026-12-14T08:00:00Z',
            bankBalance: 412_500,
            currency: 'HUF',
            manualOverride: false,
            effectiveBalance: 412_500,
            manualBalance: 400_000,
            difference: 12_500,
          },
        }),
        loading: false,
      },
      400_000,
    );
    expect(source.kind).toBe('bank');
    expect(source.effectiveBalance).toBe(412_500);
    expect(source.label).toContain('Teszt Bank');
    expect(source.hint).toContain('összekötve');
    expect(source.hint).not.toContain('nincs összekötve');
  });

  it('manual override keeps the manual balance but says the bank is connected', () => {
    const source = dashboardBalanceSource(
      {
        status: bankStatus({
          status: 'connected',
          connection: {
            aspspName: 'Teszt Bank',
            consentValidUntil: null,
            lastSyncedAt: null,
            bankBalance: 412_500,
            currency: 'HUF',
            manualOverride: true,
            effectiveBalance: 400_000,
            manualBalance: 400_000,
            difference: 12_500,
          },
        }),
        loading: false,
      },
      400_000,
    );
    expect(source.kind).toBe('manual-override');
    expect(source.effectiveBalance).toBe(400_000);
    expect(source.hint).toContain('Teszt Bank összekötve');
  });

  it('only disconnected / not_configured fall back to the manual wording', () => {
    expect(
      dashboardBalanceSource(
        { status: bankStatus({ status: 'disconnected' }), loading: false },
        1,
      ).hint,
    ).toContain('bank nincs összekötve');
    expect(
      dashboardBalanceSource(
        { status: bankStatus({ status: 'not_configured', configured: false }), loading: false },
        1,
      ).hint,
    ).toContain('nincs beállítva');
  });
});

describe('withDashboardBankBalance', () => {
  it('re-points balance and még elkölthető at the bank balance by the same delta', () => {
    const metrics = withDashboardBankBalance(
      [
        { label: 'Aktuális egyenleg', value: '400 000 Ft', hint: 'banki szinkron ellenőrzése…' },
        { label: 'Még elkölthető', value: '100 000 Ft', hint: 'egyenleg − fizetendő − tartalék' },
      ],
      { manualBalance: 400_000, disposableRemaining: 100_000 },
      {
        status: bankStatus({
          status: 'connected',
          connection: {
            aspspName: 'Teszt Bank',
            consentValidUntil: null,
            lastSyncedAt: null,
            bankBalance: 412_500,
            currency: 'HUF',
            manualOverride: false,
            effectiveBalance: 412_500,
            manualBalance: 400_000,
            difference: 12_500,
          },
        }),
        loading: false,
      },
    );
    expect(metrics[0].label).toContain('Teszt Bank');
    expect(String(metrics[0].value)).toContain('412');
    expect(String(metrics[1].value)).toContain('112');
    expect(metrics[1].hint).toContain('banki egyenleg');
  });
});
