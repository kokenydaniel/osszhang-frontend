import { describe, expect, it } from 'vitest';
import {
  normalizeUtilityBill,
  splitRatioLabel,
  utilitiesCalculations,
} from '@/calculations/utilities';
import {
  resolveUtilitiesSettings,
  utilitiesSettingsForApi,
  validateUtilitySplitSettings,
} from '@/settings/utilities';
import type { UtilityBill } from '@/types/utilities';

function bill(partial: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Villany',
    total: 10000,
    dueDate: '2026-12-10',
    paidDate: null,
    paidBy: null,
    paidByUserId: null,
    splitRule: 'shared',
    partnerSharePercent: 50,
    ...partial,
  };
}

describe('dynamic partner share ratio', () => {
  it('70/30: partner owes 30% of a shared bill the household paid', () => {
    const bills = [
      bill({ total: 10000, paidBy: 'household', paidDate: '2026-12-09', partnerSharePercent: 30 }),
    ];
    const balance = utilitiesCalculations.computeNetBalance(bills, 1, 3, true);
    expect(balance.sharedPartnerShare).toBe(3000);
    expect(balance.sharedHouseholdShare).toBe(0);
    expect(balance.netBalance).toBe(3000);
    expect(balance.partnerOwesUs).toBe(3000);
  });

  it('70/30: household owes 70% of a shared bill the partner paid', () => {
    const bills = [
      bill({ total: 10000, paidBy: 'partner', paidDate: '2026-12-09', partnerSharePercent: 30 }),
    ];
    const balance = utilitiesCalculations.computeNetBalance(bills, 1, 3, true);
    expect(balance.sharedHouseholdShare).toBe(7000);
    expect(balance.netBalance).toBe(-7000);
    expect(balance.weOwePartner).toBe(7000);
  });

  it('mixed ratios, private correction and future share stay separate', () => {
    const bills = [
      bill({ id: 1, total: 10000, paidBy: 'household', paidDate: '2026-12-09', partnerSharePercent: 30 }),
      bill({ id: 2, total: 20000, paidBy: 'partner', paidDate: '2026-12-09', partnerSharePercent: 50 }),
      bill({
        id: 3,
        total: 4000,
        paidBy: 'household',
        paidDate: '2026-12-09',
        splitRule: 'partner-private',
      }),
      bill({ id: 4, total: 6000, partnerSharePercent: 30 }),
    ];
    const balance = utilitiesCalculations.computeNetBalance(bills, 1, 3, true);
    expect(balance.sharedPartnerShare).toBe(3000);
    expect(balance.sharedHouseholdShare).toBe(10000);
    expect(balance.privateNet).toBe(4000);
    expect(balance.futurePartnerShare).toBe(1800);
    expect(balance.netBalance).toBe(3000 - 10000 + 4000);
    expect(utilitiesCalculations.summarizeSplitRatio(bills, 50)).toEqual({
      partnerSharePercent: 50,
      mixed: true,
    });
  });

  it('ourUtilityPortion follows the per-bill ratio on both sides', () => {
    const shared = bill({ total: 10000, partnerSharePercent: 30 });
    expect(utilitiesCalculations.ourUtilityPortion(shared, true, true)).toBe(7000);
    expect(utilitiesCalculations.ourUtilityPortion(shared, false, true)).toBe(3000);
    expect(utilitiesCalculations.ourUtilityPortion(shared, true, false)).toBe(10000);
  });

  it('legacy bills without a ratio read as 50', () => {
    const legacy = normalizeUtilityBill({
      id: 9,
      type: 'Gáz',
      total: 20000,
      dueDate: '2026-12-10',
      paidDate: '2026-12-09',
      paidBy: 'household',
      splitRule: 'shared',
    });
    expect(legacy.partnerSharePercent).toBe(50);
    expect(legacy.paidByUserId).toBeNull();
    const balance = utilitiesCalculations.computeNetBalance([legacy], 1, 3, true);
    expect(balance.netBalance).toBe(10000);
    expect(splitRatioLabel(30)).toBe('70/30');
    expect(utilitiesCalculations.splitRuleLabel('shared', true, 30)).toBe('Közös 70/30');
  });
});

describe('payer person resolution', () => {
  const members = [
    { id: 1, first_name: 'Anna', last_name: 'Kovács' },
    { id: 2, first_name: 'Péter', last_name: 'Nagy' },
    { id: 3, first_name: 'Erika', last_name: 'Szabó' },
  ];
  const labels = { householdSideLabel: 'Otthon', partnerSideLabel: 'Szabó Erika' };

  it('recorded member wins, legacy side falls back to side names', () => {
    expect(
      utilitiesCalculations.resolvePayerName(
        bill({ paidBy: 'household', paidByUserId: 2 }),
        members,
        labels,
      ),
    ).toBe('Nagy Péter');
    expect(
      utilitiesCalculations.resolvePayerName(bill({ paidBy: 'household' }), members, labels),
    ).toBe('Otthon');
    expect(
      utilitiesCalculations.resolvePayerName(bill({ paidBy: 'partner' }), members, labels),
    ).toBe('Szabó Erika');
    expect(utilitiesCalculations.resolvePayerName(bill({}), members, labels)).toBeNull();
  });

  it('default payer: recorded, then configured, then current user', () => {
    const base = {
      memberIds: [1, 2, 3],
      partnerId: 3,
      configuredDefaultUserId: 2,
      currentUserId: 1,
    };
    expect(
      utilitiesCalculations.defaultPayerUserId({ ...base, bill: bill({ paidByUserId: 3 }) }),
    ).toBe(3);
    expect(
      utilitiesCalculations.defaultPayerUserId({ ...base, bill: bill({ paidBy: 'partner' }) }),
    ).toBe(3);
    expect(utilitiesCalculations.defaultPayerUserId({ ...base, bill: bill({}) })).toBe(2);
    expect(
      utilitiesCalculations.defaultPayerUserId({
        ...base,
        configuredDefaultUserId: 99,
        bill: bill({}),
      }),
    ).toBe(1);
  });

  it('payment payload derives the side from the person', () => {
    expect(utilitiesCalculations.buildPaymentPayload(3, '2026-12-09', 3)).toEqual({
      paidDate: '2026-12-09',
      paidByUserId: 3,
      paidBy: 'partner',
    });
    expect(utilitiesCalculations.buildPaymentPayload(2, '2026-12-09', 3)).toEqual({
      paidDate: '2026-12-09',
      paidByUserId: 2,
      paidBy: 'household',
    });
    expect(utilitiesCalculations.buildPaymentPayload(2, '2026-12-09', null).paidBy).toBe(
      'household',
    );
    expect(utilitiesCalculations.buildUnpayPayload()).toEqual({
      paidDate: null,
      paidByUserId: null,
      paidBy: null,
    });
  });
});

describe('bill form payload', () => {
  const fields = {
    type: 'Villany',
    total: '12000',
    dueDate: '2026-12-10',
    splitRule: 'shared' as const,
    partnerSharePercent: 30,
  };

  it('editing preserves the recorded payment', () => {
    const existing = bill({
      paidBy: 'partner',
      paidByUserId: 3,
      paidDate: '2026-12-09',
      partnerSharePercent: 30,
    });
    const payload = utilitiesCalculations.buildBillFormPayload(fields, true, existing);
    expect(payload.paidBy).toBe('partner');
    expect(payload.paidByUserId).toBe(3);
    expect(payload.paidDate).toBe('2026-12-09');
    expect(payload.partnerSharePercent).toBe(30);
  });

  it('split disabled: new bill is shared, edit keeps rule and ratio', () => {
    const created = utilitiesCalculations.buildBillFormPayload(fields, false, null);
    expect(created.splitRule).toBe('shared');
    expect(created.paidBy).toBeNull();
    expect(created.paidDate).toBeNull();

    const existing = bill({ splitRule: 'partner-private', partnerSharePercent: 30 });
    const edited = utilitiesCalculations.buildBillFormPayload(
      { ...fields, splitRule: 'shared', partnerSharePercent: 50 },
      false,
      existing,
    );
    expect(edited.splitRule).toBe('partner-private');
    expect(edited.partnerSharePercent).toBe(30);
  });
});

describe('utilities settings payload', () => {
  it('resolves the partner share with a 50 default and clamps it', () => {
    expect(resolveUtilitiesSettings(null).partner_share_percent).toBe(50);
    expect(
      resolveUtilitiesSettings({
        utilities_settings: { partner_share_percent: 30 },
      }).partner_share_percent,
    ).toBe(30);
    expect(
      resolveUtilitiesSettings({
        utilities_settings: { partner_share_percent: 140 },
      }).partner_share_percent,
    ).toBe(100);
  });

  it('API payload preserves every key', () => {
    expect(
      utilitiesSettingsForApi({
        clone_from_previous_month: false,
        settlement_auto_suggest: true,
        default_payer_user_id: 2,
        partner_share_percent: 30,
        split_participants: [
          { user_id: 1, percent: 70 },
          { user_id: 3, percent: 30 },
        ],
      }),
    ).toEqual({
      clone_from_previous_month: false,
      settlement_auto_suggest: true,
      default_payer_user_id: 2,
      partner_share_percent: 30,
      split_participants: [
        { user_id: 1, percent: 70 },
        { user_id: 3, percent: 30 },
      ],
    });
  });

  it('enabling the split requires a partner and a valid percent', () => {
    expect(
      validateUtilitySplitSettings({
        splitEnabled: true,
        partnerId: null,
        partnerSharePercent: 30,
      }),
    ).not.toBeNull();
    expect(
      validateUtilitySplitSettings({
        splitEnabled: true,
        partnerId: 3,
        partnerSharePercent: 101,
      }),
    ).not.toBeNull();
    expect(
      validateUtilitySplitSettings({
        splitEnabled: true,
        partnerId: 3,
        partnerSharePercent: 30,
      }),
    ).toBeNull();
    expect(
      validateUtilitySplitSettings({
        splitEnabled: false,
        partnerId: null,
        partnerSharePercent: 50,
      }),
    ).toBeNull();
  });
});
