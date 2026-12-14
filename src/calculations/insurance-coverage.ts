import type { InsurancePolicy } from '@/types/insurance';
import { missingFxCurrencies, toHuf } from '@/utils/money';

/**
 * Coverage math for insurance policies. Pure and honest about gaps:
 * a policy without entered coverage/replacement figures reports
 * „missing”, never an assumed value.
 */

/** Policy as returned by the API, including the additive coverage fields. */
export type InsurancePolicyWithCoverage = InsurancePolicy & {
  coverageAmount?: number | null;
  replacementValue?: number | null;
  annualIncome?: number | null;
  coverage_amount?: number | null;
  replacement_value?: number | null;
  annual_income?: number | null;
};

export function policyCoverageAmount(policy: InsurancePolicyWithCoverage): number | null {
  const value = policy.coverageAmount ?? policy.coverage_amount ?? null;
  return value !== null && Number(value) > 0 ? Number(value) : null;
}

export function policyReplacementValue(policy: InsurancePolicyWithCoverage): number | null {
  const value = policy.replacementValue ?? policy.replacement_value ?? null;
  return value !== null && Number(value) > 0 ? Number(value) : null;
}

export function policyAnnualIncome(policy: InsurancePolicyWithCoverage): number | null {
  const value = policy.annualIncome ?? policy.annual_income ?? null;
  return value !== null && Number(value) > 0 ? Number(value) : null;
}

export type CoverageStatus =
  | 'missing-coverage'
  | 'missing-replacement'
  | 'underinsured'
  | 'covered';

export interface PolicyCoverage {
  policyId: number;
  name: string;
  currency: string;
  isLifeInvestment: boolean;
  /** Entered figures in the policy's own currency (null = not entered). */
  coverageAmount: number | null;
  replacementValue: number | null;
  annualIncome: number | null;
  /** HUF equivalents for cross-policy sums (0 when no known rate). */
  coverageHuf: number | null;
  replacementHuf: number | null;
  /** Replacement minus coverage in HUF, when both are known; ≥ 0. */
  gapHuf: number | null;
  /** Coverage as a percentage of replacement value, when both known. */
  coveragePercent: number | null;
  /** Coverage ÷ yearly income, when both are entered. */
  incomeMultiple: number | null;
  status: CoverageStatus;
}

export function computePolicyCoverage(
  policy: InsurancePolicyWithCoverage,
  exchangeRates: Record<string, number> = { HUF: 1 },
): PolicyCoverage {
  const coverageAmount = policyCoverageAmount(policy);
  const replacementValue = policyReplacementValue(policy);
  const annualIncome = policyAnnualIncome(policy);

  const coverageHuf =
    coverageAmount === null ? null : Math.round(toHuf(coverageAmount, policy.currency, exchangeRates));
  const replacementHuf =
    replacementValue === null
      ? null
      : Math.round(toHuf(replacementValue, policy.currency, exchangeRates));

  const bothKnown = coverageAmount !== null && replacementValue !== null;
  const status: CoverageStatus =
    coverageAmount === null
      ? 'missing-coverage'
      : replacementValue === null
        ? 'missing-replacement'
        : coverageAmount < replacementValue
          ? 'underinsured'
          : 'covered';

  return {
    policyId: policy.id,
    name: policy.name,
    currency: policy.currency,
    isLifeInvestment: policy.policyKind === 'life_investment',
    coverageAmount,
    replacementValue,
    annualIncome,
    coverageHuf,
    replacementHuf,
    gapHuf:
      bothKnown && coverageHuf !== null && replacementHuf !== null
        ? Math.max(0, replacementHuf - coverageHuf)
        : null,
    coveragePercent: bothKnown
      ? Math.round(((coverageAmount as number) / (replacementValue as number)) * 100)
      : null,
    incomeMultiple:
      coverageAmount !== null && annualIncome !== null
        ? Math.round((coverageAmount / annualIncome) * 10) / 10
        : null,
    status,
  };
}

export interface CoverageSummary {
  rows: PolicyCoverage[];
  /** Totals over policies where both figures are entered (HUF). */
  totalCoverageHuf: number;
  /** Entered coverage summed over every policy that has one (HUF). */
  totalEnteredCoverageHuf: number;
  /** Active policies with an entered coverage amount. */
  enteredCoverageCount: number;
  totalReplacementHuf: number;
  totalGapHuf: number;
  fullyKnownCount: number;
  underinsured: PolicyCoverage[];
  missingData: PolicyCoverage[];
  missingFxCurrencies: string[];
}

export function computeCoverageSummary(
  policies: readonly InsurancePolicyWithCoverage[],
  exchangeRates: Record<string, number> = { HUF: 1 },
): CoverageSummary {
  const rows = policies.map((policy) => computePolicyCoverage(policy, exchangeRates));
  const fullyKnown = rows.filter((row) => row.gapHuf !== null);
  return {
    rows,
    totalCoverageHuf: fullyKnown.reduce((sum, row) => sum + (row.coverageHuf ?? 0), 0),
    totalEnteredCoverageHuf: rows.reduce((sum, row) => sum + (row.coverageHuf ?? 0), 0),
    enteredCoverageCount: rows.filter((row) => row.coverageAmount !== null).length,
    totalReplacementHuf: fullyKnown.reduce(
      (sum, row) => sum + (row.replacementHuf ?? 0),
      0,
    ),
    totalGapHuf: fullyKnown.reduce((sum, row) => sum + (row.gapHuf ?? 0), 0),
    fullyKnownCount: fullyKnown.length,
    underinsured: rows.filter((row) => row.status === 'underinsured'),
    missingData: rows.filter(
      (row) => row.status === 'missing-coverage' || row.status === 'missing-replacement',
    ),
    missingFxCurrencies: missingFxCurrencies(
      policies.map((p) => p.currency),
      exchangeRates,
    ),
  };
}
