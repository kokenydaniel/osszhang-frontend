import {
  TAX_ADVANTAGE_COMBINED_REFUND_CAP_HUF,
  TAX_ADVANTAGE_RULES,
  type TaxAdvantageKind,
  type TaxAdvantageRule,
} from '@/config/finance-insights';
import type { Investment, SavingsAccount } from '@/types';
import { missingFxCurrencies, toHuf } from '@/utils/money';

export type { TaxAdvantageKind };

/**
 * A savings account/goal as returned by the API, including the additive
 * tax-advantage tag. Defined here (not in types/) so the insight panels
 * own their extended shape.
 */
export type SavingsAccountWithTaxTag = SavingsAccount & {
  taxAdvantageType?: TaxAdvantageKind | null;
  tax_advantage_type?: TaxAdvantageKind | null;
};

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/**
 * Which tax-advantaged kind an account belongs to: the explicit tag
 * wins; untagged accounts are recognised by institution name so
 * existing „Önkéntes nyugdíjpénztár” accounts work without re-entry.
 * NYESZ is checked before voluntary pension because its name also
 * contains „nyugdíj”.
 */
export function detectTaxAdvantageKind(
  account: Pick<SavingsAccountWithTaxTag, 'institution' | 'taxAdvantageType' | 'tax_advantage_type'>,
): TaxAdvantageKind | null {
  const tagged = account.taxAdvantageType ?? account.tax_advantage_type ?? null;
  if (tagged) return tagged;
  const name = normalizeForMatch(account.institution ?? '');
  const ordered = [...TAX_ADVANTAGE_RULES].sort((a, b) =>
    a.kind === 'nyesz' ? -1 : b.kind === 'nyesz' ? 1 : 0,
  );
  for (const rule of ordered) {
    if (rule.nameHints.some((hint) => name.includes(hint))) return rule.kind;
  }
  return null;
}

export interface TaxOptimizationRow {
  rule: TaxAdvantageRule;
  /** Accounts recognised for this kind (empty = none tagged/named). */
  accountNames: string[];
  /** Gross deposits recorded this calendar year, HUF. */
  paidThisYearHuf: number;
  paymentCount: number;
  /** 20% of payments, capped at the kind's refund cap. */
  refundHuf: number;
  /** Further payment needed this year to max out the refund. */
  remainingToMaxHuf: number;
  /** Extra refund that remaining payment would earn. */
  extraRefundHuf: number;
  isMaxedOut: boolean;
}

export interface TaxOptimization {
  year: number;
  rows: TaxOptimizationRow[];
  /** Sum of per-kind refunds before the combined cap. */
  refundBeforeCombinedCapHuf: number;
  /** Refund after the combined yearly cap. */
  totalRefundHuf: number;
  combinedCapHuf: number;
  combinedCapApplied: boolean;
  /** True when at least one account is recognised for any kind. */
  hasAnyAccount: boolean;
  /** Currencies excluded from HUF sums (no known exchange rate). */
  missingFxCurrencies: string[];
}

/**
 * Tax optimization from real recorded movements only: deposits (positive
 * movements) dated in `year` on recognised accounts. Withdrawals do not
 * reduce the refund basis shown here; the panel says so. Accounts with
 * an unknown currency rate are excluded and reported, never summed raw.
 */
export function computeTaxOptimization(
  accounts: readonly SavingsAccountWithTaxTag[],
  year: number,
  exchangeRates: Record<string, number> = { HUF: 1 },
): TaxOptimization {
  const byKind = new Map<TaxAdvantageKind, SavingsAccountWithTaxTag[]>();
  for (const account of accounts) {
    const kind = detectTaxAdvantageKind(account);
    if (!kind) continue;
    byKind.set(kind, [...(byKind.get(kind) ?? []), account]);
  }

  const rows = TAX_ADVANTAGE_RULES.map((rule): TaxOptimizationRow => {
    const kindAccounts = byKind.get(rule.kind) ?? [];
    let paid = 0;
    let paymentCount = 0;
    for (const account of kindAccounts) {
      for (const entry of account.ledger ?? []) {
        if (entry.amount <= 0) continue;
        if (!entry.date.startsWith(`${year}-`)) continue;
        paid += toHuf(entry.amount, account.currency, exchangeRates);
        paymentCount += 1;
      }
    }
    const paidThisYearHuf = Math.round(paid);
    const refundHuf = Math.min(
      rule.refundCapHuf,
      Math.round(paidThisYearHuf * rule.refundRate),
    );
    const remainingToMaxHuf = Math.max(0, rule.contributionCapHuf - paidThisYearHuf);
    return {
      rule,
      accountNames: kindAccounts.map((a) => a.institution),
      paidThisYearHuf,
      paymentCount,
      refundHuf,
      remainingToMaxHuf,
      extraRefundHuf: Math.max(0, rule.refundCapHuf - refundHuf),
      isMaxedOut: remainingToMaxHuf === 0 && kindAccounts.length > 0,
    };
  });

  const refundBeforeCombinedCapHuf = rows.reduce((sum, row) => sum + row.refundHuf, 0);
  const totalRefundHuf = Math.min(
    TAX_ADVANTAGE_COMBINED_REFUND_CAP_HUF,
    refundBeforeCombinedCapHuf,
  );

  return {
    year,
    rows,
    refundBeforeCombinedCapHuf,
    totalRefundHuf,
    combinedCapHuf: TAX_ADVANTAGE_COMBINED_REFUND_CAP_HUF,
    combinedCapApplied: totalRefundHuf < refundBeforeCombinedCapHuf,
    hasAnyAccount: rows.some((row) => row.accountNames.length > 0),
    missingFxCurrencies: missingFxCurrencies(
      accounts
        .filter((a) => detectTaxAdvantageKind(a) !== null)
        .map((a) => a.currency),
      exchangeRates,
    ),
  };
}

// ---------------------------------------------------------------------------
// Real return: nominal rate minus the (labelled) inflation assumption.
// ---------------------------------------------------------------------------

export interface RealReturnRow {
  investmentId: number;
  name: string;
  principalHuf: number;
  nominalPercent: number;
  /** nominal − inflation assumption (approximation, labelled in UI). */
  realPercent: number;
}

export interface RealReturn {
  inflationAssumptionPercent: number;
  rows: RealReturnRow[];
  /** Principal-weighted nominal rate across rated investments. */
  weightedNominalPercent: number | null;
  weightedRealPercent: number | null;
  totalPrincipalHuf: number;
  /** Investments left out because no rate is recorded for them. */
  unratedCount: number;
}

export function computeRealReturn(
  investments: readonly Investment[],
  inflationAssumptionPercent: number,
): RealReturn {
  const rows: RealReturnRow[] = [];
  let unratedCount = 0;
  for (const inv of investments) {
    const nominal = Number(inv.annualInterestRate);
    const principal = Number(inv.principalAmount) || 0;
    if (!Number.isFinite(nominal) || nominal <= 0 || principal <= 0) {
      unratedCount += 1;
      continue;
    }
    rows.push({
      investmentId: inv.id,
      name: inv.name,
      principalHuf: principal,
      nominalPercent: nominal,
      realPercent: nominal - inflationAssumptionPercent,
    });
  }
  rows.sort((a, b) => b.principalHuf - a.principalHuf);

  const totalPrincipalHuf = rows.reduce((sum, row) => sum + row.principalHuf, 0);
  const weightedNominalPercent =
    totalPrincipalHuf > 0
      ? rows.reduce((sum, row) => sum + row.nominalPercent * row.principalHuf, 0) /
        totalPrincipalHuf
      : null;

  return {
    inflationAssumptionPercent,
    rows,
    weightedNominalPercent,
    weightedRealPercent:
      weightedNominalPercent === null
        ? null
        : weightedNominalPercent - inflationAssumptionPercent,
    totalPrincipalHuf,
    unratedCount,
  };
}

// ---------------------------------------------------------------------------
// Annual set-aside: monthly deposits / withdrawals / net from movements,
// with every withdrawal reason, plus the unified chronological movements
// list grouped by account (sub-envelope shape, savings semantics).
// ---------------------------------------------------------------------------

export interface AnnualSetAsideMonth {
  month: number;
  depositedHuf: number;
  withdrawnHuf: number;
  netHuf: number;
  /** Every withdrawal this month, chronological, with its reason. */
  withdrawals: Array<{ date: string; accountName: string; reason: string; amountHuf: number }>;
}

export interface AnnualSetAside {
  year: number;
  months: AnnualSetAsideMonth[];
  totalDepositedHuf: number;
  totalWithdrawnHuf: number;
  totalNetHuf: number;
  /** Accounts counted (count_in_savings not switched off). */
  accountCount: number;
  missingFxCurrencies: string[];
}

export function computeAnnualSetAside(
  accounts: readonly SavingsAccount[],
  year: number,
  exchangeRates: Record<string, number> = { HUF: 1 },
): AnnualSetAside {
  const counted = accounts.filter((a) => a.count_in_savings !== false);
  const months: AnnualSetAsideMonth[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    depositedHuf: 0,
    withdrawnHuf: 0,
    netHuf: 0,
    withdrawals: [],
  }));

  for (const account of counted) {
    for (const entry of account.ledger ?? []) {
      if (!entry.date.startsWith(`${year}-`)) continue;
      const monthIndex = Number(entry.date.slice(5, 7)) - 1;
      if (monthIndex < 0 || monthIndex > 11) continue;
      const amountHuf = toHuf(entry.amount, account.currency, exchangeRates);
      const month = months[monthIndex];
      if (amountHuf >= 0) {
        month.depositedHuf += amountHuf;
      } else {
        month.withdrawnHuf += -amountHuf;
        month.withdrawals.push({
          date: entry.date,
          accountName: account.institution,
          reason: entry.reason,
          amountHuf: -amountHuf,
        });
      }
    }
  }

  for (const month of months) {
    month.depositedHuf = Math.round(month.depositedHuf);
    month.withdrawnHuf = Math.round(month.withdrawnHuf);
    month.netHuf = month.depositedHuf - month.withdrawnHuf;
    month.withdrawals.sort((a, b) => a.date.localeCompare(b.date));
    for (const w of month.withdrawals) w.amountHuf = Math.round(w.amountHuf);
  }

  return {
    year,
    months,
    totalDepositedHuf: months.reduce((s, m) => s + m.depositedHuf, 0),
    totalWithdrawnHuf: months.reduce((s, m) => s + m.withdrawnHuf, 0),
    totalNetHuf: months.reduce((s, m) => s + m.netHuf, 0),
    accountCount: counted.length,
    missingFxCurrencies: missingFxCurrencies(
      counted.map((a) => a.currency),
      exchangeRates,
    ),
  };
}

export interface MovementEntry {
  id: number;
  date: string;
  accountName: string;
  reason: string;
  /** Signed HUF amount: deposit +, withdrawal −. */
  amountHuf: number;
}

export interface MovementsByAccount {
  accountId: number;
  accountName: string;
  owner: string;
  /** Net of this account's movements in the year, HUF. */
  netHuf: number;
  entryCount: number;
  /** Chronological, oldest first. */
  entries: MovementEntry[];
}

/**
 * Unified movements view: every counted account/goal as a sub-envelope
 * with its chronological movements for the year — same shape everywhere,
 * savings sign semantics (befizetés +, kivétel −).
 */
export function buildMovementsByAccount(
  accounts: readonly SavingsAccount[],
  year: number,
  exchangeRates: Record<string, number> = { HUF: 1 },
): MovementsByAccount[] {
  return accounts
    .filter((a) => a.count_in_savings !== false)
    .map((account) => {
      const entries: MovementEntry[] = (account.ledger ?? [])
        .filter((entry) => entry.date.startsWith(`${year}-`))
        .map((entry) => ({
          id: entry.id,
          date: entry.date,
          accountName: account.institution,
          reason: entry.reason,
          amountHuf: Math.round(toHuf(entry.amount, account.currency, exchangeRates)),
        }))
        .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
      return {
        accountId: account.id,
        accountName: account.institution,
        owner: account.owner,
        netHuf: entries.reduce((sum, e) => sum + e.amountHuf, 0),
        entryCount: entries.length,
        entries,
      };
    })
    .filter((group) => group.entryCount > 0)
    .sort((a, b) => Math.abs(b.netHuf) - Math.abs(a.netHuf));
}
