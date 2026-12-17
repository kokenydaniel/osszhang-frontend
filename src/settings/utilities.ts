import config from '@/config/config';

export type UtilitiesSettings = {
  clone_from_previous_month: boolean;
  settlement_auto_suggest: boolean;
  default_payer_user_id: number | null;
  /** The split partner's default share of shared bills, in percent (0-100). */
  partner_share_percent: number;
};

export const DEFAULT_UTILITIES_SETTINGS: UtilitiesSettings = { ...config.moduleDefaults.utilities };

/** A percent clamped to 0-100; anything unusable falls back (default 50). */
export function normalizePartnerSharePercent(value: unknown, fallback = 50): number {
  if (value === null || value === undefined || value === '') return fallback;
  const pct = Number(value);
  if (!Number.isFinite(pct)) return fallback;
  return Math.min(100, Math.max(0, pct));
}

type HouseholdLike = {
  utilities_settings?: Partial<UtilitiesSettings>;
  utilitiesSettings?: Partial<UtilitiesSettings>;
};

export function resolveUtilitiesSettings(household?: HouseholdLike | null): UtilitiesSettings {
  const raw = household?.utilities_settings ?? household?.utilitiesSettings;
  if (!raw) return { ...DEFAULT_UTILITIES_SETTINGS };

  const payer = raw.default_payer_user_id;
  const payerId =
    payer === null || payer === undefined ? null : Number(payer);

  return {
    clone_from_previous_month:
      raw.clone_from_previous_month ?? DEFAULT_UTILITIES_SETTINGS.clone_from_previous_month,
    settlement_auto_suggest:
      raw.settlement_auto_suggest ?? DEFAULT_UTILITIES_SETTINGS.settlement_auto_suggest,
    default_payer_user_id: payerId && Number.isFinite(payerId) && payerId > 0 ? payerId : null,
    partner_share_percent: normalizePartnerSharePercent(
      raw.partner_share_percent,
      DEFAULT_UTILITIES_SETTINGS.partner_share_percent,
    ),
  };
}

/**
 * The settings object as sent to the API: every key preserved, the
 * partner share clamped to a valid percent.
 */
export function utilitiesSettingsForApi(value: UtilitiesSettings): UtilitiesSettings {
  return {
    clone_from_previous_month: value.clone_from_previous_month,
    settlement_auto_suggest: value.settlement_auto_suggest,
    default_payer_user_id: value.default_payer_user_id,
    partner_share_percent: normalizePartnerSharePercent(value.partner_share_percent),
  };
}

/**
 * Frontend guard for the Rezsi split settings: enabling the split
 * needs a partner, and the partner share must be a percent.
 * Returns a Hungarian error message, or null when the settings save.
 */
export function validateUtilitySplitSettings(input: {
  splitEnabled: boolean;
  partnerId: number | null;
  partnerSharePercent: number;
}): string | null {
  if (
    !Number.isFinite(input.partnerSharePercent) ||
    input.partnerSharePercent < 0 ||
    input.partnerSharePercent > 100
  ) {
    return 'A partner része 0 és 100% között lehet.';
  }
  if (input.splitEnabled && !input.partnerId) {
    return 'Válassz elszámolási partnert a rezsi megosztáshoz.';
  }
  return null;
}
