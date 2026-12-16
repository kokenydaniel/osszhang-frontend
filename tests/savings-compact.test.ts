import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeAnnualSetAside,
  computeNamedEmergencyReserve,
  computeSavingsHeroTotal,
} from '@/calculations/savings-insights';
import { computeEmergencyFund } from '@/calculations/net-worth';
import type { Investment, SavingsAccount } from '@/types';

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function account(partial: Partial<SavingsAccount>): SavingsAccount {
  return {
    id: 1,
    type: 'account',
    institution: 'Számla',
    currency: 'HUF',
    owner: 'Közös',
    count_in_savings: true,
    goalAmount: 0,
    currentAmount: 0,
    targetDate: null,
    ledger: [],
    ...partial,
  };
}

function investment(partial: Partial<Investment>): Investment {
  return {
    id: 1,
    name: 'Állampapír',
    type: 'bond',
    principalAmount: 1_000_000,
    annualInterestRate: 0,
    purchaseDate: '2026-01-01',
    maturityDate: null,
    owner: 'Közös',
    countInSavings: true,
    ...partial,
  };
}

describe('savings overview calculations', () => {
  it('emergency months only from an explicitly named counted reserve', () => {
    const accounts = [
      account({ id: 1, currentAmount: 900_000 }),
      account({
        id: 2,
        type: 'goal',
        institution: 'Vésztartalék',
        currentAmount: 750_000,
        goalAmount: 1_500_000,
      }),
      account({
        id: 3,
        type: 'goal',
        institution: 'Vésztartalék külön',
        count_in_savings: false,
        currentAmount: 500_000,
      }),
    ];
    const reserve = computeNamedEmergencyReserve(accounts);
    expect(reserve?.amountHuf).toBe(750_000);
    expect(reserve?.accountNames).toEqual(['Vésztartalék']);
    expect(
      computeEmergencyFund({ reserve: reserve?.amountHuf ?? 0, monthlyFixedCosts: 250_000 })
        .monthsCovered,
    ).toBe(3);
    expect(computeNamedEmergencyReserve([account({ currentAmount: 900_000 })])).toBeNull();
  });

  it('annual net keeps every withdrawal reason, newest month data intact', () => {
    const annual = computeAnnualSetAside(
      [
        account({
          ledger: [
            { id: 1, date: '2026-12-01', amount: 100_000, reason: 'Befizetés' },
            { id: 2, date: '2026-12-10', amount: -45_000, reason: 'Ajándék' },
            { id: 3, date: '2026-12-11', amount: -15_000, reason: 'Szerviz' },
            { id: 4, date: '2026-11-05', amount: -90_000, reason: 'Utazás' },
          ],
        }),
        account({
          id: 2,
          count_in_savings: false,
          ledger: [{ id: 5, date: '2026-12-12', amount: -999_000, reason: 'Külön pénz' }],
        }),
      ],
      2026,
    );
    expect(annual.totalDepositedHuf).toBe(100_000);
    expect(annual.totalWithdrawnHuf).toBe(150_000);
    expect(annual.totalNetHuf).toBe(-50_000);
    expect(annual.months[11].withdrawals.map((w) => w.reason)).toEqual(['Szerviz', 'Ajándék']);
  });

  it('excluded items stay out of the total and are reported once', () => {
    const total = computeSavingsHeroTotal({
      accounts: [
        account({ id: 1, currentAmount: 1_450_000 }),
        account({ id: 2, type: 'goal', currentAmount: 900_000 }),
        account({ id: 3, count_in_savings: false, currentAmount: 200_000 }),
      ],
      investments: [investment({ principalAmount: 2_300_000 })],
    });
    expect(total.totalHuf).toBe(4_650_000);
    expect(total.excludedCount).toBe(1);
    expect(total.excludedHuf).toBe(200_000);
  });
});

describe('compact savings page (approved preview)', () => {
  const page = read('src/components/savings/savings-page.tsx');
  const overview = read('src/components/savings/savings-overview.tsx');
  const accountRow = read('src/components/savings/savings-account-card.tsx');
  const goalRow = read('src/components/savings/savings-goal-card.tsx');
  const investmentRow = read('src/components/savings/savings-investment-card.tsx');
  const rowActions = read('src/components/savings/savings-row-actions.tsx');
  const annual = read('src/components/savings/savings-annual-panel.tsx');
  const hook = read('src/hooks/useSavingsPageData.ts');

  it('total and composition live in one overview, no metric strip or sidebar', () => {
    expect(page).toContain('<SavingsOverview');
    expect(page).not.toContain('MetricStrip');
    expect(page).not.toContain('HeroCard');
    expect(page).not.toContain('lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]');
    expect(page).toContain('xl:grid-cols-2');
    expect(overview).toContain('Megtakarítás összesen');
    expect(overview).toContain('Összetétel');
    expect(overview).toContain('Vésztartalék');
    expect(overview).toContain('Befektetési arány');
    expect(overview).toContain('nettó félretett');
  });

  it('excluded notice only renders when an excluded item exists', () => {
    expect(overview).toContain('heroTotal.excludedCount > 0');
    expect(overview).not.toContain('vállalkozás pénze');
    expect(annual).toContain('hasExcludedAccounts');
    expect(annual).not.toContain('pl. vállalkozás');
  });

  it('rows are compact with menu actions and reader view-only switch/delete', () => {
    for (const row of [accountRow, goalRow, investmentRow]) {
      expect(row).toContain('<SavingsRowActions');
      expect(row).not.toContain('MiniSwitch');
      expect(row).not.toContain('md:grid-cols-2');
    }
    expect(rowActions).toContain('MoreVertical');
    expect(rowActions).toContain('menuitemcheckbox');
    expect(rowActions).toContain('!isReader && counted !== undefined');
    expect(rowActions).toContain('!isReader && onDelete !== undefined');
    expect(accountRow).toContain('onOpenLedger(acc.id)');
    expect(goalRow).toContain('Hátralévő');
    expect(investmentRow).toContain('Részletes szerkesztés');
    expect(investmentRow).toContain('Következő kamat szerkesztése');
  });

  it('annual detail starts collapsed and lists withdrawal reasons', () => {
    expect(annual).toContain('useState(false)');
    expect(annual).toContain('Havi részletek és kivételi okok');
    expect(annual).toContain('month.withdrawals.map');
    expect(annual).toContain('Mozgások számlánként');
  });

  it('emergency fixed costs reuse the dashboard budget composition', () => {
    expect(hook).toContain('computeFixedVariableSplit');
    expect(hook).toContain('computeNamedEmergencyReserve');
    expect(hook).toContain('dedupeDebtInstallmentExpenses');
    expect(hook).not.toContain('savingsMetrics');
  });

  it('no provider, family or business names are hardcoded in savings UI', () => {
    const savingsUi = [
      page,
      overview,
      accountRow,
      goalRow,
      investmentRow,
      annual,
      read('src/components/savings/new-asset-modal.tsx'),
      read('src/components/savings/savings-item-icon.ts'),
      read('src/components/savings/savings-ui.ts'),
    ].join('\n');
    expect(savingsUi).not.toMatch(/Little Loom|Revolut|OTP|Erste|Raiffeisen|UniCredit|Szandi/i);
  });
});
