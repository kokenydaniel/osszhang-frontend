/**
 * Static assumptions for the expert insight panels (savings tax
 * optimization, real return, insurance coverage). These are product
 * constants, not user data: panels label them as assumptions and never
 * present them as the household's own numbers.
 */

export type TaxAdvantageKind = 'voluntary_pension' | 'health_fund' | 'nyesz';

export interface TaxAdvantageRule {
  kind: TaxAdvantageKind;
  label: string;
  /** Share of the year's payments refunded from SZJA (20%). */
  refundRate: number;
  /** Yearly refund cap for this kind, HUF. */
  refundCapHuf: number;
  /** Yearly payment needed to reach the refund cap, HUF. */
  contributionCapHuf: number;
  /** Institution-name fragments used to recognise an untagged account. */
  nameHints: string[];
}

/**
 * Hungarian SZJA refund rules for the three tax-advantaged savings
 * kinds: 20% of the year's payments, capped per kind, with a combined
 * yearly cap across all three. Payments only count in the calendar
 * year they are made (Dec 31 deadline).
 */
export const TAX_ADVANTAGE_RULES: TaxAdvantageRule[] = [
  {
    kind: 'voluntary_pension',
    label: 'Önkéntes nyugdíjpénztár',
    refundRate: 0.2,
    refundCapHuf: 150_000,
    contributionCapHuf: 750_000,
    nameHints: ['nyugdijpenztar', 'nyugdij'],
  },
  {
    kind: 'health_fund',
    label: 'Egészség- és önsegélyező pénztár',
    refundRate: 0.2,
    refundCapHuf: 150_000,
    contributionCapHuf: 750_000,
    nameHints: ['egeszsegpenztar', 'onsegelyezo', 'egeszseg'],
  },
  {
    kind: 'nyesz',
    label: 'NYESZ (nyugdíj-előtakarékossági számla)',
    refundRate: 0.2,
    refundCapHuf: 100_000,
    contributionCapHuf: 500_000,
    nameHints: ['nyesz', 'nyugdij-elotakarekossagi'],
  },
];

/** Combined yearly SZJA refund cap across all three kinds, HUF. */
export const TAX_ADVANTAGE_COMBINED_REFUND_CAP_HUF = 280_000;

/**
 * Default inflation assumption for the real-return panel (%/year).
 * Shown labelled as an assumption and editable in the panel; it is not
 * measured household data.
 */
export const DEFAULT_INFLATION_ASSUMPTION_PERCENT = 4;

/**
 * Indicative life-cover target as a multiple of yearly income, shown
 * only as a labelled benchmark next to the household's own multiple.
 */
export const LIFE_COVER_INCOME_MULTIPLE_BENCHMARK = 10;
