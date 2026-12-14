import { describe, expect, it } from 'vitest';
import { utilitiesCalculations } from '@/calculations/utilities';
import { businessCalculations } from '@/calculations/business';
import type { UtilityBill } from '@/types/utilities';
import type { BusinessOrder } from '@/types/business';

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
      [bill({ paidBy: 'Mi', paidDate: '2026-12-09' })],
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
