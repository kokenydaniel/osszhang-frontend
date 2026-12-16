import { describe, expect, it } from 'vitest';
import {
  normalizeUtilityBill,
  normalizeUtilityPayer,
  normalizeUtilitySplitRule,
  utilitiesCalculations,
} from '@/calculations/utilities';
import { resolveUtilityTemplates } from '@/config/utility-templates';
import { businessCalculations } from '@/calculations/business';
import { compactUtilityPaidLabel } from '@/components/utilities/bill-payment-label';
import type { UtilityBill } from '@/types/utilities';
import type { BusinessOrder } from '@/types/business';
import { buildBusinessOrderPayload } from '@/components/business/business-order-modal';
import { DEFAULT_BUSINESS_SETTINGS } from '@/settings/business';

function bill(partial: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Villany',
    total: 10000,
    dueDate: '2026-12-10',
    paidDate: null,
    paidBy: null,
    splitRule: 'shared',
    ...partial,
  };
}

function order(partial: Partial<BusinessOrder>): BusinessOrder {
  return {
    id: 1,
    date: '2026-12-05',
    customerName: 'Vevő',
    channel: 'Webshop',
    paymentMethod: 'Kártya',
    provider: 'Barion',
    destination: '',
    amount: 10000,
    paidDate: null,
    state: 'KINT',
    orderStatus: '',
    ...partial,
  };
}

describe('utilities hero summary', () => {
  const bills = [
    bill({ id: 1, total: 10000, dueDate: '2026-12-20', paidDate: '2026-12-09' }),
    bill({ id: 2, total: 30000, dueDate: '2026-12-05' }),
    bill({ id: 3, total: 5000, dueDate: '2026-12-25' }),
  ];

  it('splits paid / unpaid, overdue is a subset of unpaid', () => {
    const s = utilitiesCalculations.summarizeMonth(bills, false, '2026-12-14');
    expect(s.total).toBe(45000);
    expect(s.paidTotal).toBe(10000);
    expect(s.unpaidTotal).toBe(35000);
    expect(s.overdueTotal).toBe(30000);
    expect(s.paidCount).toBe(1);
    expect(s.unpaidCount).toBe(2);
    expect(s.overdueCount).toBe(1);
    expect(s.nextUnpaid?.id).toBe(2);
  });

  it('with split enabled a paid date alone does not count as paid', () => {
    const s = utilitiesCalculations.summarizeMonth(bills, true, '2026-12-14');
    expect(s.paidTotal).toBe(0);
    expect(s.unpaidTotal).toBe(45000);
    const withPayer = utilitiesCalculations.summarizeMonth(
      [bill({ paidBy: 'household', paidDate: '2026-12-09' })],
      true,
      '2026-12-14',
    );
    expect(withPayer.paidTotal).toBe(10000);
  });

  it('empty month is all zero, no next unpaid', () => {
    const s = utilitiesCalculations.summarizeMonth([], false, '2026-12-14');
    expect(s.total).toBe(0);
    expect(s.nextUnpaid).toBeUndefined();
  });
});

describe('business hero summary', () => {
  const orders = [
    order({ id: 1, amount: 20000, state: 'RENDBEN', channel: 'Webshop' }),
    order({ id: 2, amount: 5000, state: 'KINT', channel: 'Meska' }),
    order({ id: 3, amount: 15000, state: 'RENDBEN', channel: 'Webshop' }),
  ];

  it('total is recorded revenue split by paid state', () => {
    const s = businessCalculations.summarizeOrders(orders);
    expect(s).toEqual({ total: 40000, paidTotal: 35000, pendingTotal: 5000, count: 3, paidCount: 2 });
  });

  it('channel breakdown sums and sorts largest first', () => {
    expect(businessCalculations.channelBreakdown(orders)).toEqual([
      { name: 'Webshop', value: 35000 },
      { name: 'Meska', value: 5000 },
    ]);
  });

  it('VAT estimate: gross input extracts VAT, net input adds it, AAM is zero', () => {
    const gross = businessCalculations.estimateVat(127000, {
      tax_regime: 'vat',
      default_vat_percent: 27,
      price_input_mode: 'gross',
    });
    expect(gross).toEqual({ vatPercent: 27, vatAmount: 27000, grossTotal: 127000 });

    const net = businessCalculations.estimateVat(100000, {
      tax_regime: 'vat',
      default_vat_percent: 27,
      price_input_mode: 'net',
    });
    expect(net).toEqual({ vatPercent: 27, vatAmount: 27000, grossTotal: 127000 });

    const aam = businessCalculations.estimateVat(100000, {
      tax_regime: 'aam',
      default_vat_percent: 27,
      price_input_mode: 'gross',
    });
    expect(aam.vatAmount).toBe(0);
    expect(aam.vatPercent).toBe(0);
  });
});

describe('utility paid badge label', () => {
  it('compact late / early / on-time labels reuse paymentTimingBadge', () => {
    expect(compactUtilityPaidLabel('2026-11-30', '2026-12-03')).toBe(
      'Kifizetve: dec. 3. · 3 nap késéssel',
    );
    expect(compactUtilityPaidLabel('2026-12-05', '2026-12-03')).toBe(
      'Kifizetve: dec. 3. · 2 nappal korábban',
    );
    expect(compactUtilityPaidLabel('2026-12-03', '2026-12-03')).toBe(
      'Kifizetve: dec. 3. · határidőre',
    );
    expect(compactUtilityPaidLabel('2026-12-03', null)).toBeNull();
  });
});

describe('business order status filters', () => {
  const orders = [
    order({ id: 1, date: '2026-12-05', orderStatus: 'Feldolgozás alatt', state: 'KINT' }),
    order({ id: 2, date: '2026-12-10', orderStatus: 'Teljesítve', state: 'RENDBEN', paidDate: '2026-12-11' }),
    order({ id: 3, date: '2026-12-10', orderStatus: '', state: 'KINT_PARKOL' }),
    order({ id: 4, date: '2026-12-01', orderStatus: 'Régi státusz', state: 'KINT', paidDate: '2026-12-02' }),
  ];
  const statuses = ['Függőben', 'Feldolgozás alatt', 'Teljesítve'];
  const base = { payment: 'all' as const, workflow: null, fallbackStatus: 'Függőben' };

  it('payment kind uses paidDate or state, parked stays separate', () => {
    expect(businessCalculations.orderPaymentKind(orders[1])).toBe('paid');
    expect(businessCalculations.orderPaymentKind(orders[3])).toBe('paid');
    expect(businessCalculations.orderPaymentKind(orders[2])).toBe('parked');
    expect(businessCalculations.orderPaymentKind(orders[0])).toBe('pending');
    expect(
      businessCalculations.orderPaymentKind(order({ state: 'RENDBEN', paidDate: null })),
    ).toBe('paid');
  });

  it('newest date first, same-day tie by id descending', () => {
    expect(businessCalculations.sortOrdersNewest(orders).map((o) => o.id)).toEqual([3, 2, 1, 4]);
    expect(
      businessCalculations.filterOrdersByStatus(orders, { ...base, payment: 'pending' }).map((o) => o.id),
    ).toEqual([3, 1]);
    expect(
      businessCalculations
        .filterOrdersByStatus(orders, { ...base, payment: 'paid', workflow: 'Teljesítve' })
        .map((o) => o.id),
    ).toEqual([2]);
  });

  it('counts cross-filter and keep configured order plus legacy statuses', () => {
    const all = businessCalculations.orderStatusFilterCounts(orders, statuses, base);
    expect(all.payment).toEqual({ all: 4, paid: 2, pending: 2 });
    expect(all.workflow).toEqual([
      { status: 'Függőben', count: 1 },
      { status: 'Feldolgozás alatt', count: 1 },
      { status: 'Teljesítve', count: 1 },
      { status: 'Régi státusz', count: 1 },
    ]);

    const paidOnly = businessCalculations.orderStatusFilterCounts(orders, statuses, {
      ...base,
      payment: 'paid',
    });
    expect(paidOnly.workflow).toEqual([
      { status: 'Függőben', count: 0 },
      { status: 'Feldolgozás alatt', count: 0 },
      { status: 'Teljesítve', count: 1 },
      { status: 'Régi státusz', count: 1 },
    ]);

    const inProgress = businessCalculations.orderStatusFilterCounts(orders, statuses, {
      ...base,
      workflow: 'Feldolgozás alatt',
    });
    expect(inProgress.payment).toEqual({ all: 1, paid: 0, pending: 1 });
  });
});

describe('business order payment date payload', () => {
  const values = {
    orderDate: '2026-12-05',
    customer: 'Vevő',
    amount: '10000',
    channel: 'Webshop',
    payment: 'Kártya',
    provider: 'Barion',
    destination: 'Szolgáltatónál parkol',
    paidDate: '',
    hasInvoice: false,
    invoiceId: '',
  };

  it('sends an explicit null when the payment date is cleared', () => {
    const payload = buildBusinessOrderPayload(
      values,
      order({ paidDate: '2026-12-11', state: 'RENDBEN' }),
      DEFAULT_BUSINESS_SETTINGS,
    );

    expect(payload).toMatchObject({ paidDate: null, state: 'KINT' });
    expect(Object.prototype.hasOwnProperty.call(payload, 'paidDate')).toBe(true);
  });

  it('preserves parked state when clearing a payment date', () => {
    const payload = buildBusinessOrderPayload(
      values,
      order({ paidDate: '2026-12-11', state: 'KINT_PARKOL' }),
      DEFAULT_BUSINESS_SETTINGS,
    );

    expect(payload).toMatchObject({ paidDate: null, state: 'KINT_PARKOL' });
  });

  it('derives paid state from a recorded payment date', () => {
    expect(businessCalculations.deriveOrderState('2026-12-11', 'KINT_PARKOL')).toBe('RENDBEN');
    expect(businessCalculations.deriveOrderState(null, 'RENDBEN')).toBe('KINT');
  });
});

describe('generic utility payer/split values', () => {
  it('maps legacy stored values onto the generic ones on read', () => {
    // The old stored strings, exactly as older rows still carry them.
    expect(normalizeUtilityPayer('Mi')).toBe('household');
    expect(normalizeUtilityPayer('Ildi')).toBe('partner');
    expect(normalizeUtilitySplitRule('dani-private')).toBe('household-private');
    expect(normalizeUtilitySplitRule('ildi-private')).toBe('partner-private');
    expect(normalizeUtilityBill({
      id: 9, type: 'Gáz', total: 20000, dueDate: '2026-12-10',
      paidDate: '2026-12-09', paidBy: 'Ildi', splitRule: 'ildi-private',
    })).toMatchObject({ paidBy: 'partner', splitRule: 'partner-private' });
  });

  it('passes generic values through and defaults unknown ones safely', () => {
    expect(normalizeUtilityPayer('household')).toBe('household');
    expect(normalizeUtilityPayer('partner')).toBe('partner');
    expect(normalizeUtilityPayer(null)).toBeNull();
    expect(normalizeUtilityPayer('valaki')).toBeNull();
    expect(normalizeUtilitySplitRule('shared')).toBe('shared');
    expect(normalizeUtilitySplitRule('household-private')).toBe('household-private');
    expect(normalizeUtilitySplitRule('partner-private')).toBe('partner-private');
    expect(normalizeUtilitySplitRule(undefined)).toBe('shared');
    expect(utilitiesCalculations.householdPrivateRule()).toBe('household-private');
    expect(utilitiesCalculations.partnerPrivateRule()).toBe('partner-private');
  });

  it('ledger math is identical for legacy and generic bills', () => {
    const generic = [
      bill({ id: 1, total: 10000, paidBy: 'household', splitRule: 'shared' }),
      bill({ id: 2, total: 6000, paidBy: 'partner', splitRule: 'household-private' }),
      bill({ id: 3, total: 4000, paidBy: 'household', splitRule: 'partner-private' }),
    ];
    const legacy = [
      { ...generic[0], paidBy: 'Mi' },
      { ...generic[1], paidBy: 'Ildi', splitRule: 'dani-private' },
      { ...generic[2], paidBy: 'Mi', splitRule: 'ildi-private' },
    ] as unknown as UtilityBill[];
    expect(utilitiesCalculations.computeAbsoluteLedger(legacy)).toEqual(
      utilitiesCalculations.computeAbsoluteLedger(generic),
    );
    expect(utilitiesCalculations.computeAbsoluteLedger(generic)).toEqual({
      householdReceivable: 9000,
      householdPayable: 6000,
      householdPaidTotal: 14000,
      partnerPaidTotal: 6000,
    });
  });

  it('budget portion and payer label follow the generic side', () => {
    const labels = {
      onHouseholdSide: true,
      householdPayerLabel: 'Te (háztartás)',
      partnerPayerLabel: 'Anna',
    };
    expect(utilitiesCalculations.payerSideLabel('household', labels)).toBe('Te (háztartás)');
    expect(utilitiesCalculations.payerSideLabel('partner', labels)).toBe('Anna');
    const paid = bill({ total: 10000, paidDate: '2026-12-09', paidBy: 'partner' });
    expect(utilitiesCalculations.budgetBillPortion(paid, true, true)).toBe(0);
    expect(utilitiesCalculations.budgetBillPortion(paid, false, true)).toBe(10000);
  });

  it('templates normalize a legacy split rule and build generic payloads', () => {
    const templates = resolveUtilityTemplates({
      utility_templates: [
        { type: 'Víz', total: 5000, due_day: 12, split_rule: 'ildi-private' as never },
        { type: 'Gáz', total: 20000, due_day: 15, split_rule: 'shared' },
      ],
    });
    expect(templates.map((t) => t.split_rule)).toEqual(['partner-private', 'shared']);
    expect(
      utilitiesCalculations.buildTemplateBillPayload(templates[0], 2026, 12).splitRule,
    ).toBe('partner-private');
  });
});
