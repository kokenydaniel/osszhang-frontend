import config from '@/config/config';
import { normalizeSplitParticipants } from '@/calculations/utility-split';
import type { UtilitySplitParticipantSetting } from '@/types/utilities';

export type UtilitiesSettings = {
  clone_from_previous_month: boolean;
  settlement_auto_suggest: boolean;
  default_payer_user_id: number | null;
  /** The split partner's default share of shared bills, in percent (0-100). */
  partner_share_percent: number;
  /**
   * Default multi-participant split: members and percents summing to
   * 100. Empty = not configured; the legacy partner fields apply.
   */
  split_participants: UtilitySplitParticipantSetting[];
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

  const participants = normalizeSplitParticipants(raw.split_participants);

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
    split_participants: participants
      ? participants.map((p) => ({ user_id: p.userId, percent: p.percent }))
      : [],
  };
}

/**
 * The settings object as sent to the API: every key preserved, the
 * partner share clamped to a valid percent, and the participant
 * list normalized to integer percents summing to exactly 100.
 */
export function utilitiesSettingsForApi(value: UtilitiesSettings): UtilitiesSettings {
  const participants = normalizeSplitParticipants(value.split_participants);
  return {
    clone_from_previous_month: value.clone_from_previous_month,
    settlement_auto_suggest: value.settlement_auto_suggest,
    default_payer_user_id: value.default_payer_user_id,
    partner_share_percent: normalizePartnerSharePercent(value.partner_share_percent),
    split_participants: participants
      ? participants.map((p) => ({ user_id: p.userId, percent: p.percent }))
      : [],
  };
}

/**
 * Frontend guard for the Rezsi split settings: enabling the split
 * needs participants (or a legacy partner) and a valid percent. The
 * participant percents always sum to 100 by construction (the
 * sliders redistribute), so the sum never blocks saving.
 * Returns a Hungarian error message, or null when the settings save.
 */
export function validateUtilitySplitSettings(input: {
  splitEnabled: boolean;
  partnerId: number | null;
  partnerSharePercent: number;
  participantCount?: number;
}): string | null {
  if (
    !Number.isFinite(input.partnerSharePercent) ||
    input.partnerSharePercent < 0 ||
    input.partnerSharePercent > 100
  ) {
    return 'A partner része 0 és 100% között lehet.';
  }
  if (input.splitEnabled && !input.partnerId && !(input.participantCount && input.participantCount > 0)) {
    return 'Válassz résztvevőket a rezsi megosztáshoz.';
  }
  if (input.splitEnabled && input.participantCount !== undefined && input.participantCount < 2) {
    return 'Legalább két résztvevő kell a rezsi megosztáshoz.';
  }
  return null;
}
