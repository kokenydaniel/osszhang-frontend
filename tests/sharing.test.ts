import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SHARING_MODE_OPTIONS,
  amountInputValue,
  buildSharingUpdate,
  hungarianDative,
  normalizeSharingMode,
  parseAmountInput,
  settlementBalanceLabel,
  sharingModeLabel,
  sharingRuleLabel,
  shouldShowSettlementPanel,
  sortSettlementBalances,
  totalSettlementAmount,
  transactionSharingFields,
} from '@/calculations/sharing';
import {
  normalizeHouseholdSharing,
  normalizeSettlements,
} from '@/lib/api-client/clients/sharing-client';
import type { SettlementBalance } from '@/types';

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

const balance = (
  from_name: string,
  to_name: string,
  amount: number,
): SettlementBalance => ({
  from_user_id: 1,
  from_name,
  to_user_id: 2,
  to_name,
  amount,
});

describe('sharing labels', () => {
  it('offers the three pot modes in plain Hungarian, fully shared first', () => {
    expect(SHARING_MODE_OPTIONS.map((option) => option.mode)).toEqual([
      'fully_shared',
      'separate',
      'partial',
    ]);
    expect(SHARING_MODE_OPTIONS.map((option) => option.title)).toEqual([
      'Teljesen közös',
      'Külön kassza',
      'Részben közös fix hozzájárulás',
    ]);
    expect(sharingModeLabel('partial')).toBe('Részben közös fix hozzájárulás');
  });

  it('labels every bearing rule, with the category rule as the empty choice', () => {
    expect(sharingRuleLabel('equal')).toBe('Fele-fele');
    expect(sharingRuleLabel('income')).toBe('Jövedelemarányos');
    expect(sharingRuleLabel('fixed')).toBe('Fix hozzájárulás arányában');
    expect(sharingRuleLabel('own')).toBe('Saját');
    expect(sharingRuleLabel(null)).toBe('Kategória szabálya');
    expect(sharingRuleLabel(undefined)).toBe('Kategória szabálya');
  });

  it('tolerates partial_shared / partially_shared on read, defaults safely', () => {
    expect(normalizeSharingMode('partial')).toBe('partial');
    expect(normalizeSharingMode('partial_shared')).toBe('partial');
    expect(normalizeSharingMode('partially_shared')).toBe('partial');
    expect(normalizeSharingMode('separate')).toBe('separate');
    expect(normalizeSharingMode('something-new')).toBe('fully_shared');
    expect(normalizeSharingMode(undefined)).toBe('fully_shared');
  });
});

describe('settlement display', () => {
  it('writes "X tartozik Y-nak: összeg" with Hungarian dative', () => {
    const format = (amount: number) => `${amount} Ft`;
    expect(settlementBalanceLabel(balance('Anna', 'Péter', 12500), format)).toBe(
      'Anna tartozik Péternek: 12500 Ft',
    );
    expect(settlementBalanceLabel(balance('Péter', 'Anna', 3000), format)).toBe(
      'Péter tartozik Annának: 3000 Ft',
    );
    expect(hungarianDative('Béla')).toBe('Bélának');
    expect(hungarianDative('Eszter')).toBe('Eszternek');
  });

  it('sorts biggest debt first and totals the open debts', () => {
    const balances = [
      balance('Anna', 'Péter', 3000),
      balance('Péter', 'Anna', 12500),
      balance('Anna', 'Eszter', 3000),
    ];
    expect(sortSettlementBalances(balances).map((b) => b.amount)).toEqual([
      12500, 3000, 3000,
    ]);
    expect(totalSettlementAmount(balances)).toBe(18500);
    expect(totalSettlementAmount([])).toBe(0);
  });
});

describe('sharing amounts and save payload', () => {
  it('parses typed Ft amounts and renders saved ones', () => {
    expect(parseAmountInput('350 000')).toBe(350000);
    expect(parseAmountInput('120000,6')).toBe(120001);
    expect(parseAmountInput('')).toBe(0);
    expect(parseAmountInput('-5000')).toBe(0);
    expect(parseAmountInput('nem szám')).toBe(0);
    expect(amountInputValue(350000)).toBe('350000');
    expect(amountInputValue(0)).toBe('');
    expect(amountInputValue(undefined)).toBe('');
  });

  it('builds the PUT body: category defaults, whole Ft, partial member left out', () => {
    const payload = buildSharingUpdate({
      mode: 'partial',
      categories: ['Élelmiszer', 'Rezsi'],
      categoryRules: { Rezsi: 'income' },
      members: [
        { id: 1, name: 'Anna', role: 'admin' },
        { id: 2, name: 'Péter', role: 'editor' },
        { id: 3, name: 'Eszter', role: 'partial' },
      ],
      memberIncomes: { '1': '400 000', '2': '300000', '3': '999999' },
      fixedContributions: { '1': '150000', '2': '', '3': '50000' },
    });
    expect(payload).toEqual({
      mode: 'partial',
      category_rules: { Élelmiszer: 'equal', Rezsi: 'income' },
      member_incomes: { '1': 400000, '2': 300000 },
      fixed_contributions: { '1': 150000, '2': 0 },
    });
  });
});

describe('transaction sharing fields', () => {
  it('fully shared and incomes send nothing, so the payload is unchanged', () => {
    expect(
      transactionSharingFields({
        mode: 'fully_shared',
        type: 'expense',
        payerUserId: 1,
        sharingRule: 'equal',
      }),
    ).toEqual({});
    expect(
      transactionSharingFields({
        mode: 'separate',
        type: 'income',
        payerUserId: 1,
        sharingRule: 'equal',
      }),
    ).toEqual({});
    expect(
      transactionSharingFields({
        mode: null,
        type: 'expense',
        payerUserId: 1,
        sharingRule: 'equal',
      }),
    ).toEqual({});
  });

  it('separate/partial expenses send payer and rule, null rule = category', () => {
    expect(
      transactionSharingFields({
        mode: 'separate',
        type: 'expense',
        payerUserId: 2,
        sharingRule: 'own',
      }),
    ).toEqual({ payerUserId: 2, sharingRule: 'own' });
    expect(
      transactionSharingFields({
        mode: 'partial',
        type: 'expense',
        payerUserId: 1,
        sharingRule: '',
      }),
    ).toEqual({ payerUserId: 1, sharingRule: null });
  });
});

describe('sharing API normalization', () => {
  it('reads settings top-level and under sharing, with members', () => {
    const body = {
      mode: 'partially_shared',
      category_rules: { Rezsi: 'fixed', Rossz: 'nope' },
      member_incomes: { '1': '400000' },
      fixed_contributions: { '1': 150000 },
      members: [{ id: 1, name: 'Anna', role: 'admin' }],
      sharing: { mode: 'partially_shared' },
    };
    expect(normalizeHouseholdSharing(body)).toEqual({
      mode: 'partial',
      category_rules: { Rezsi: 'fixed' },
      member_incomes: { '1': 400000 },
      fixed_contributions: { '1': 150000 },
      members: [{ id: 1, name: 'Anna', role: 'admin' }],
    });
    expect(
      normalizeHouseholdSharing({
        sharing: { mode: 'separate', members: [] },
      })?.mode,
    ).toBe('separate');
    expect(normalizeHouseholdSharing({})).toBeNull();
    expect(normalizeHouseholdSharing(null)).toBeNull();
  });

  it('reads the fresh settlements payload returned by POST', () => {
    const fresh = normalizeSettlements({
      balances: [],
      history: [
        {
          id: 7,
          from_name: 'Anna',
          to_name: 'Péter',
          amount: 12500,
          note: null,
          created_at: '2026-12-15T10:00:00Z',
        },
      ],
      settlement: { id: 7 },
    });
    expect(fresh?.balances).toEqual([]);
    expect(fresh?.history[0]?.amount).toBe(12500);
    expect(normalizeSettlements({ settlement: { id: 7 } })).toBeNull();
  });
});

describe('sharing wiring', () => {
  const panel = read('src/components/settings/household/sharing-panel.tsx');
  const settlementPanel = read('src/components/dashboard/dashboard-settlement-panel.tsx');
  const dashboardPage = read('src/components/dashboard/dashboard-page.tsx');
  const invitations = read('src/components/settings/household/household-invitations.tsx');
  const householdTab = read('src/components/settings/household/household-tab.tsx');
  const settingsPage = read('src/components/settings/settings-page.tsx');
  const txForm = read('src/components/budget/budget-transaction-form.tsx');
  const txModal = read('src/components/budget/budget-transaction-modal.tsx');
  const client = read('src/lib/api-client/clients/sharing-client.ts');

  it('settings panel holds only the kassza rules, no settlement', () => {
    expect(householdTab).toContain('<SharingPanel />');
    expect(panel).toContain('Kassza szabályai');
    expect(panel).toContain('SHARING_MODE_OPTIONS');
    expect(panel).not.toContain('Nincs rendezendő tartozás.');
    expect(panel).not.toContain('Korábbi rendezések');
    expect(panel).not.toContain('getSettlements');
    expect(panel).toContain('Privát kassza');
    expect(panel).toContain('csak maga látja');
  });

  it('settlement lives on the dashboard, collapsed, hidden when fully shared and zero', () => {
    expect(dashboardPage).toContain('<DashboardSettlementPanel');
    expect(settlementPanel).toContain('DashboardCollapsiblePanel');
    expect(settlementPanel).toContain('title="Elszámolás"');
    expect(settlementPanel).toContain('Nincs rendezendő tartozás.');
    expect(settlementPanel).toContain('Rendezve');
    expect(settlementPanel).toContain('Korábbi rendezések');
    expect(settlementPanel).toContain('shouldShowSettlementPanel');
    expect(shouldShowSettlementPanel('fully_shared', 0, 0)).toBe(false);
    expect(shouldShowSettlementPanel('fully_shared', 5000, 0)).toBe(true);
    expect(shouldShowSettlementPanel('fully_shared', 0, 2)).toBe(true);
    expect(shouldShowSettlementPanel('separate', 0, 0)).toBe(true);
    expect(shouldShowSettlementPanel('partial', 0, 0)).toBe(true);
  });

  it('household tab order: name, members, add member, kassza rules', () => {
    const name = householdTab.indexOf('title="Háztartás neve"');
    const members = householdTab.indexOf('title="Családtagok"');
    const addMember = householdTab.indexOf('<HouseholdInvitations');
    const rules = householdTab.indexOf('<SharingPanel />');
    expect(name).toBeGreaterThan(-1);
    expect(members).toBeGreaterThan(name);
    expect(addMember).toBeGreaterThan(members);
    expect(rules).toBeGreaterThan(addMember);
  });

  it('invite and manual creation share one block and one role selector', () => {
    expect(invitations).toContain('title="Tag hozzáadása"');
    expect(invitations).toContain('Fiók létrehozása kézzel');
    expect(invitations).toContain('Függő meghívók');
    expect(invitations).toContain('onRoleChange');
    expect(householdTab).toContain('role={newMemberData.role}');
    expect(householdTab).not.toContain('title="Új családtag"');
    expect(householdTab).not.toContain('title="Új tag meghívása"');
    // Manual creation keeps every field, including module permissions.
    expect(householdTab).toContain('id="new-member-form"');
    expect(householdTab).toContain('Ideiglenes jelszó');
    expect(householdTab).toContain('Alapértelmezett modul jogosultságok');
  });

  it('reader is read-only and partial users never get the panel', () => {
    expect(panel).toContain('disabled={isReader}');
    expect(panel).toContain('disabled={isReader || isSaving}');
    expect(settlementPanel).toContain('disabled={isReader || isSettling}');
    expect(panel).toContain('if (isPartial) return null;');
    expect(settlementPanel).toContain('isPartial');
    // Settings already hides the household tab for partial participants.
    expect(settingsPage).toContain("tab.id === 'profile'");
  });

  it('collapsed summaries and 44px targets in the panel', () => {
    expect(panel).toContain('SettingsCollapsibleSection');
    expect(panel).toContain('title="Tagok összegei"');
    expect(panel).toContain('title="Kategóriák szabálya"');
    expect(panel).toContain('min-h-11');
    expect(panel).toContain('min-w-0');
  });

  it('budget form shows payer/rule only outside fully shared expenses', () => {
    expect(txForm).toContain('Ki fizette?');
    expect(txForm).toContain('Ki viseli?');
    expect(txForm).toContain("sharing.mode !== 'fully_shared'");
    expect(txForm).toContain("txType === 'expense'");
    expect(txModal).toContain('sharingClient');
    expect(txModal).toContain('.getSharing()');
    expect(txModal).toContain('transactionSharingFields({');
    expect(txModal).toContain('txPayerUserId');
    expect(txModal).toContain('txSharingRule');
  });

  it('client hits the contract endpoints', () => {
    expect(client).toContain("getJson('household/sharing')");
    expect(client).toContain("putJson('household/sharing', data)");
    expect(client).toContain("getJson('settlements')");
    expect(client).toContain("postJson('settlements', data)");
  });
});
