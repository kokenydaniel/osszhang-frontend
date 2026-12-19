import type {
  UtilityBill,
  UtilityPayer,
  UtilitySettlement,
  UtilitySplitRule,
  UserProfile,
} from '@/types';
import type { CreateUtilityBillPayload, RawUtilityBill } from '@/types/utilities';
import { compareDates, hasSettlementDate, isPastDueDate, matchesMonthYear } from '@/utils/dates';
import { formatDisplayName } from '@/utils/person-name';
import { formatHUF, formatDate } from '@/utils';
import { HELP } from '@/config/help';
import { resolveUtilityTemplates, type UtilityTemplate } from '@/config/utility-templates';
import { normalizePartnerSharePercent, resolveUtilitiesSettings } from '@/settings/utilities';
import {
  billSharePercents,
  defaultParticipantsFromLegacy,
  isGroupParticipant,
  normalizePrivateOwnerParticipant,
  normalizeSplitParticipants,
  participantMemberIds,
  participantName,
  singleHouseholdSideParticipant,
  type SplitContext,
  type SplitParticipant,
} from '@/calculations/utility-split';
import type { UtilityPrivateOwnerParticipant } from '@/types/utilities';
import { formatDisplayName as formatMemberName } from '@/utils/person-name';

export { normalizePartnerSharePercent };
import type { MetricItem } from '@/components/design';
import {
  ArrowLeftRight,
  CheckCircle,
  Clock,
  Receipt,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface UtilityBalanceResult {
  partnerOwesUs: number;
  weOwePartner: number;
  wePaidGrandTotal: number;
  partnerPaidGrandTotal: number;
  netBalance: number;
  /**
   * Formula parts, always in absolute household-vs-partner terms
   * (positive net = the partner owes the household side), regardless
   * of who is looking. The settlement card prints these with names.
   */
  /** Partner's share of shared bills the household side paid. */
  sharedPartnerShare: number;
  /** Household side's share of shared bills the partner paid. */
  sharedHouseholdShare: number;
  /** Private-bill correction: positive = partner owes the household. */
  privateNet: number;
  /** Partner's share of shared bills not paid yet (future note). */
  futurePartnerShare: number;
}

export interface UtilitySplitLabels {
  onHouseholdSide: boolean;
  partnerId: number | null;
  splitPartnerUser: UserProfile | undefined;
  householdSideLabel: string;
  partnerSideLabel: string;
  householdPayerLabel: string;
  partnerPayerLabel: string;
  counterpartyLabel: string;
}

export interface UtilitySettlementOption {
  id: UtilitySplitRule;
  title: string;
  description: string;
  example: string;
  icon: LucideIcon;
}

export interface UtilityBillFormFields {
  type: string;
  total: string;
  dueDate: string;
  splitRule: UtilitySplitRule;
  partnerSharePercent?: number;
  /**
   * Per-bill participant override for a shared bill. Null = reset to
   * the household default; undefined = leave as recorded.
   */
  splitParticipants?: SplitParticipant[] | null;
  /** Owner of a private bill; null clears it back to the side rule. */
  privateOwnerUserId?: number | null;
  /** Group bearing a private bill (snapshot); exclusive with the owner. */
  privateOwnerParticipant?: UtilityPrivateOwnerParticipant | null;
}

/**
 * Who is looking at the utilities, for budget portions: a partial
 * participant bears only their own share; a full member's budget
 * bears the household side (the total minus the partial
 * participants' shares), exactly as the old two-party rule did.
 */
export interface UtilityViewerContext {
  viewerId: number | null;
  isPartial: boolean;
  partnerId: number | null;
  splitEnabled: boolean;
  defaultParticipants: SplitParticipant[] | null;
  /** True when split_participants is stored, not legacy-derived. */
  hasConfiguredParticipants: boolean;
  members: Array<{ id: number; name?: string; role?: string }>;
}

export interface UtilityMonthSummary {
  /** Sum of every bill due in the month, paid or not. */
  total: number;
  paidTotal: number;
  unpaidTotal: number;
  /** Subset of unpaid whose due date already passed. */
  overdueTotal: number;
  paidCount: number;
  unpaidCount: number;
  overdueCount: number;
  totalCount: number;
  /** First unpaid bill in due-date order, if any. */
  nextUnpaid: UtilityBill | undefined;
}

export interface UtilityMetricContext {
  utilitySplitEnabled: boolean;
  /** Default partner share percent, for the dynamic ratio label. */
  partnerSharePercent?: number;
  /** True when the month's shared bills use differing ratios. */
  mixedRatio?: boolean;
  monthSettlement: UtilitySettlement | undefined;
  counterpartyLabel: string;
  rawNetBalance: number;
  partnerOwesUsTotal: number;
  weOwePartnerTotal: number;
  wePaidGrandTotal: number;
  partnerPaidGrandTotal: number;
  filteredBills: UtilityBill[];
  paidCount: number;
  totalCount: number;
}

/** Generic payer side for a stored/API value; unknown or empty = no payer. */
export function normalizeUtilityPayer(value: unknown): UtilityPayer | null {
  if (value === 'household') return 'household';
  if (value === 'partner') return 'partner';
  return null;
}

/** Generic split rule for a stored/API value; unknown = shared. */
export function normalizeUtilitySplitRule(value: unknown): UtilitySplitRule {
  if (value === 'household-private') return 'household-private';
  if (value === 'partner-private') return 'partner-private';
  return 'shared';
}

/** The partner's share percent of one bill; legacy bills read as 50. */
export function billPartnerSharePercent(
  bill: { partnerSharePercent?: number | string | null },
): number {
  return normalizePartnerSharePercent(bill.partnerSharePercent, 50);
}

/** A bill read from the API with generic payer/split values. */
export function normalizeUtilityBill(bill: RawUtilityBill): UtilityBill {
  const payerUserId =
    bill.paidByUserId === null || bill.paidByUserId === undefined
      ? null
      : Number(bill.paidByUserId);
  const ownerId =
    bill.privateOwnerUserId === null || bill.privateOwnerUserId === undefined
      ? null
      : Number(bill.privateOwnerUserId);
  return {
    ...bill,
    paidBy: normalizeUtilityPayer(bill.paidBy),
    paidByUserId:
      payerUserId !== null && Number.isFinite(payerUserId) && payerUserId > 0
        ? payerUserId
        : null,
    splitRule: normalizeUtilitySplitRule(bill.splitRule),
    partnerSharePercent: billPartnerSharePercent(bill),
    splitParticipants: normalizeSplitParticipants(bill.splitParticipants),
    privateOwnerUserId:
      ownerId !== null && Number.isFinite(ownerId) && ownerId > 0 ? ownerId : null,
    privateOwnerParticipant: normalizePrivateOwnerParticipant(
      bill.privateOwnerParticipant,
    ),
  };
}

/** "70/30" for a partner share percent (household share first). */
export function splitRatioLabel(partnerSharePercent: number): string {
  const partnerPct = normalizePartnerSharePercent(partnerSharePercent, 50);
  return `${100 - partnerPct}/${partnerPct}`;
}

const emptyBalance: UtilityBalanceResult = {
  partnerOwesUs: 0,
  weOwePartner: 0,
  wePaidGrandTotal: 0,
  partnerPaidGrandTotal: 0,
  netBalance: 0,
  sharedPartnerShare: 0,
  sharedHouseholdShare: 0,
  privateNet: 0,
  futurePartnerShare: 0,
};

export const utilitiesCalculations = {
  isLegacySettlementBill(bill: Pick<UtilityBill, 'type'>): boolean {
    return /kiegyenlít/i.test(bill.type);
  },

  filterBillsForDisplay(bills: UtilityBill[]): UtilityBill[] {
    return bills.filter((b) => !utilitiesCalculations.isLegacySettlementBill(b));
  },

  isBillUnsettled(
    bill: Pick<UtilityBill, 'paidDate' | 'paidBy'> & { paidByUserId?: number | null },
    splitEnabled: boolean,
  ): boolean {
    // With the split on, a recorded payer (person or side) settles the
    // bill; without it, the paid date does.
    if (splitEnabled) return !normalizeUtilityPayer(bill.paidBy) && !bill.paidByUserId;
    return !hasSettlementDate(bill.paidDate);
  },

  isBillOverdue(
    bill: Pick<UtilityBill, 'dueDate' | 'paidDate' | 'paidBy'> & { paidByUserId?: number | null },
    options: { splitEnabled: boolean; today?: string },
  ): boolean {
    if (!utilitiesCalculations.isBillUnsettled(bill, options.splitEnabled)) return false;
    return isPastDueDate(bill.dueDate, options.today);
  },

  billMatchesMonthYear(dueDate: string, month: number, year: number): boolean {
    return matchesMonthYear(dueDate, month, year);
  },

  filterBillsByMonth(bills: UtilityBill[], month: number, year: number): UtilityBill[] {
    return bills.filter((b) => utilitiesCalculations.billMatchesMonthYear(b.dueDate, month, year));
  },

  sortBillsByDueDate(bills: UtilityBill[]): UtilityBill[] {
    return [...bills].sort((a, b) => compareDates(a.dueDate, b.dueDate));
  },

  computeAbsoluteLedger(bills: UtilityBill[]): {
    householdReceivable: number;
    householdPayable: number;
    householdPaidTotal: number;
    partnerPaidTotal: number;
    sharedPartnerShare: number;
    sharedHouseholdShare: number;
    privateNet: number;
    futurePartnerShare: number;
  } {
    let householdReceivable = 0;
    let householdPayable = 0;
    let householdPaidTotal = 0;
    let partnerPaidTotal = 0;
    let sharedPartnerShare = 0;
    let sharedHouseholdShare = 0;
    let privateNet = 0;
    let futurePartnerShare = 0;

    for (const rawBill of bills) {
      const b = normalizeUtilityBill(rawBill);
      const partnerPct = b.partnerSharePercent;

      if (!b.paidBy && b.paidByUserId) b.paidBy = 'household';
      if (!b.paidBy) {
        // Not paid yet: the partner's share of a shared bill is the
        // future note on the settlement card, never part of the net.
        if (b.splitRule === 'shared') futurePartnerShare += (b.total * partnerPct) / 100;
        continue;
      }

      const householdPaid = b.paidBy === 'household';
      const partnerPaid = b.paidBy === 'partner';

      if (householdPaid) householdPaidTotal += b.total;
      if (partnerPaid) partnerPaidTotal += b.total;

      if (b.splitRule === 'shared') {
        if (householdPaid) {
          const share = (b.total * partnerPct) / 100;
          householdReceivable += share;
          sharedPartnerShare += share;
        }
        if (partnerPaid) {
          const share = (b.total * (100 - partnerPct)) / 100;
          householdPayable += share;
          sharedHouseholdShare += share;
        }
      } else if (utilitiesCalculations.isHouseholdPrivateRule(b.splitRule)) {
        if (partnerPaid) {
          householdPayable += b.total;
          privateNet -= b.total;
        }
      } else if (utilitiesCalculations.isPartnerPrivateRule(b.splitRule)) {
        if (householdPaid) {
          householdReceivable += b.total;
          privateNet += b.total;
        }
      }
    }

    return {
      householdReceivable,
      householdPayable,
      householdPaidTotal,
      partnerPaidTotal,
      sharedPartnerShare,
      sharedHouseholdShare,
      privateNet,
      futurePartnerShare,
    };
  },

  computeNetBalance(
    bills: UtilityBill[],
    viewerId: number | string | undefined | null,
    partnerId: number | string | undefined | null,
    splitEnabled: boolean,
  ): UtilityBalanceResult {
    if (!splitEnabled) return emptyBalance;

    const ledger = utilitiesCalculations.computeAbsoluteLedger(bills);
    const { householdReceivable, householdPayable, householdPaidTotal, partnerPaidTotal } = ledger;
    const formula = {
      sharedPartnerShare: ledger.sharedPartnerShare,
      sharedHouseholdShare: ledger.sharedHouseholdShare,
      privateNet: ledger.privateNet,
      futurePartnerShare: ledger.futurePartnerShare,
    };

    const onHouseholdSide = utilitiesCalculations.isHouseholdSide(viewerId, partnerId);

    if (onHouseholdSide) {
      return {
        partnerOwesUs: householdReceivable,
        weOwePartner: householdPayable,
        wePaidGrandTotal: householdPaidTotal,
        partnerPaidGrandTotal: partnerPaidTotal,
        netBalance: householdReceivable - householdPayable,
        ...formula,
      };
    }

    return {
      partnerOwesUs: householdPayable,
      weOwePartner: householdReceivable,
      wePaidGrandTotal: partnerPaidTotal,
      partnerPaidGrandTotal: householdPaidTotal,
      netBalance: householdPayable - householdReceivable,
      ...formula,
    };
  },

  isPartnerSide(
    viewerId: number | string | undefined | null,
    partnerId: number | string | undefined | null,
  ): boolean {
    if (viewerId == null || partnerId == null) return false;
    return Number(viewerId) === Number(partnerId);
  },

  isHouseholdSide(
    viewerId: number | string | undefined | null,
    partnerId: number | string | undefined | null,
  ): boolean {
    return !utilitiesCalculations.isPartnerSide(viewerId, partnerId);
  },

  resolveSplitLabels(
    viewer: Pick<UserProfile, 'id' | 'household'> | null | undefined,
  ): UtilitySplitLabels {
    const partnerId =
      viewer?.household?.utility_split_partner_id ?? viewer?.household?.utility_split_partner_id ?? null;
    const users = viewer?.household?.users ?? [];
    const onHouseholdSide = utilitiesCalculations.isHouseholdSide(viewer?.id, partnerId);

    const splitPartnerUser =
      partnerId != null ? users.find((u) => Number(u.id) === Number(partnerId)) : undefined;

    const adminUser = users.find((u) => u.role === 'admin');
    const householdName = viewer?.household?.name?.trim();

    // With a configured split whose household side is one participant
    // (a group, typically), that participant's name is the label —
    // never a generic household word beside the group.
    const members = users.map((m) => ({
      id: Number(m.id),
      name: formatDisplayName(m.first_name, m.last_name) || 'Családtag',
      role: m.role,
    }));
    const singleHouseholdSide = singleHouseholdSideParticipant({
      defaultParticipants: utilitiesCalculations.configuredSplitParticipants(
        viewer?.household,
      ),
      partnerId: partnerId != null ? Number(partnerId) : null,
      members,
    });

    const householdSideLabel =
      (singleHouseholdSide
        ? participantName(singleHouseholdSide, members)
        : '') ||
      householdName ||
      (adminUser ? formatDisplayName(adminUser.first_name, adminUser.last_name) : '') ||
      'Háztartás';

    const partnerSideLabel = splitPartnerUser
      ? formatDisplayName(splitPartnerUser.first_name, splitPartnerUser.last_name) || 'Partner'
      : 'Partner';

    const householdPayerLabel = onHouseholdSide ? `Te (${householdSideLabel})` : householdSideLabel;
    const partnerPayerLabel = onHouseholdSide ? partnerSideLabel : 'Te';
    const counterpartyLabel = onHouseholdSide ? partnerSideLabel : householdSideLabel;

    return {
      onHouseholdSide,
      partnerId: partnerId != null ? Number(partnerId) : null,
      splitPartnerUser,
      householdSideLabel,
      partnerSideLabel,
      householdPayerLabel,
      partnerPayerLabel,
      counterpartyLabel,
    };
  },

  householdPrivateRule(): UtilitySplitRule {
    return 'household-private';
  },

  partnerPrivateRule(): UtilitySplitRule {
    return 'partner-private';
  },

  viewerPrivateRule(onHouseholdSide: boolean): UtilitySplitRule {
    return onHouseholdSide ? utilitiesCalculations.householdPrivateRule() : utilitiesCalculations.partnerPrivateRule();
  },

  otherPrivateRule(onHouseholdSide: boolean): UtilitySplitRule {
    return onHouseholdSide ? utilitiesCalculations.partnerPrivateRule() : utilitiesCalculations.householdPrivateRule();
  },

  isHouseholdPrivateRule(rule: UtilitySplitRule): boolean {
    return normalizeUtilitySplitRule(rule) === 'household-private';
  },

  isPartnerPrivateRule(rule: UtilitySplitRule): boolean {
    return normalizeUtilitySplitRule(rule) === 'partner-private';
  },

  ourUtilityPortion(
    bill: Pick<UtilityBill, 'total' | 'splitRule'> & {
      partnerSharePercent?: number | string | null;
    },
    onHouseholdSide: boolean,
    splitEnabled: boolean,
  ): number {
    if (!splitEnabled) return bill.total;
    if (normalizeUtilitySplitRule(bill.splitRule) === 'shared') {
      const partnerPct = billPartnerSharePercent(bill);
      return (bill.total * (onHouseholdSide ? 100 - partnerPct : partnerPct)) / 100;
    }
    if (utilitiesCalculations.isHouseholdPrivateRule(bill.splitRule)) return onHouseholdSide ? bill.total : 0;
    if (utilitiesCalculations.isPartnerPrivateRule(bill.splitRule)) return onHouseholdSide ? 0 : bill.total;
    return 0;
  },

  budgetBillPortion(
    bill: Pick<UtilityBill, 'total' | 'splitRule' | 'paidBy' | 'paidDate'> & {
      partnerSharePercent?: number | string | null;
      paidByUserId?: number | null;
    },
    onHouseholdSide: boolean,
    utilitySplitEnabled: boolean,
  ): number {
    if (!hasSettlementDate(bill.paidDate)) return 0;
    if (!utilitySplitEnabled) return bill.total;
    const paidBy =
      normalizeUtilityPayer(bill.paidBy) ?? (bill.paidByUserId ? 'household' : null);
    if (paidBy) {
      if (onHouseholdSide && paidBy === 'household') return bill.total;
      if (!onHouseholdSide && paidBy === 'partner') return bill.total;
      return 0;
    }
    return utilitiesCalculations.ourUtilityPortion(bill, onHouseholdSide, utilitySplitEnabled);
  },

  /**
   * The stored default participants, or null when the household has
   * not configured a multi-participant split yet.
   */
  configuredSplitParticipants(
    household: UserProfile['household'] | null | undefined,
  ): SplitParticipant[] | null {
    const settings = resolveUtilitiesSettings(household);
    return normalizeSplitParticipants(settings.split_participants);
  },

  /**
   * The default participant list in effect: the stored list when
   * configured, otherwise the list the legacy partner + percent
   * setting means (partner's percent, remainder over the household
   * side), otherwise null.
   */
  resolveDefaultParticipants(
    household: UserProfile['household'] | null | undefined,
  ): SplitParticipant[] | null {
    const configured = utilitiesCalculations.configuredSplitParticipants(household);
    if (configured) return configured;
    const settings = resolveUtilitiesSettings(household);
    return defaultParticipantsFromLegacy({
      partnerId: household?.utility_split_partner_id ?? null,
      partnerSharePercent: settings.partner_share_percent,
      members: household?.users ?? [],
      defaultPayerId: settings.default_payer_user_id,
    });
  },

  /** Split context (names, partner, default list) for a viewer. */
  splitContextFor(
    viewer: Pick<UserProfile, 'id' | 'household'> | null | undefined,
  ): SplitContext {
    const labels = utilitiesCalculations.resolveSplitLabels(viewer);
    return {
      defaultParticipants: utilitiesCalculations.resolveDefaultParticipants(viewer?.household),
      partnerId: labels.partnerId,
      members: (viewer?.household?.users ?? []).map((m) => ({
        id: Number(m.id),
        name: formatMemberName(m.first_name, m.last_name) || 'Családtag',
        role: m.role,
      })),
      householdSideName: labels.householdSideLabel,
    };
  },

  /** Budget-portion context for a viewer. */
  viewerContextFor(
    viewer: Pick<UserProfile, 'id' | 'role' | 'household'> | null | undefined,
    splitEnabled: boolean,
  ): UtilityViewerContext {
    const labels = utilitiesCalculations.resolveSplitLabels(viewer);
    return {
      viewerId: viewer?.id != null ? Number(viewer.id) : null,
      isPartial: viewer?.role === 'partial',
      partnerId: labels.partnerId,
      splitEnabled,
      defaultParticipants: utilitiesCalculations.resolveDefaultParticipants(viewer?.household),
      hasConfiguredParticipants:
        utilitiesCalculations.configuredSplitParticipants(viewer?.household) !== null,
      members: (viewer?.household?.users ?? []).map((m) => ({
        id: Number(m.id),
        name: formatMemberName(m.first_name, m.last_name) || 'Családtag',
        role: m.role,
      })),
    };
  },

  /**
   * The part of a bill the viewer's budget bears. A partial
   * participant bears only their own share. A full member's budget
   * bears the household side: the total minus the partial
   * participants' shares — with a pure legacy setup that is exactly
   * the old household share, and with only full members splitting,
   * the common pot still bears the whole bill.
   */
  viewerUtilityPortion(
    bill: Pick<UtilityBill, 'total' | 'splitRule' | 'partnerSharePercent'> & {
      splitParticipants?: SplitParticipant[] | null;
      privateOwnerUserId?: number | null;
      privateOwnerParticipant?: UtilityPrivateOwnerParticipant | null;
    },
    ctx: UtilityViewerContext,
  ): number {
    if (!ctx.splitEnabled) return bill.total;
    const shares = billSharePercents(bill, {
      defaultParticipants: ctx.defaultParticipants,
      partnerId: ctx.partnerId,
      members: ctx.members.map((m) => ({ id: m.id, name: '', role: m.role })),
    });
    if (ctx.isPartial) {
      // A partial participant is always standalone, so their own
      // share is the person share naming them.
      const own = shares.find(
        (share) => !isGroupParticipant(share) && share.userId === ctx.viewerId,
      );
      return own ? (bill.total * own.percent) / 100 : 0;
    }
    const pureLegacy = !bill.splitParticipants?.length && !ctx.hasConfiguredParticipants;
    const partialIds = new Set(
      ctx.members.filter((m) => m.role === 'partial').map((m) => Number(m.id)),
    );
    const outsidePercent = shares
      .filter(
        (share) =>
          (!isGroupParticipant(share) && partialIds.has(share.userId)) ||
          (pureLegacy &&
            ctx.partnerId != null &&
            participantMemberIds(share).includes(ctx.partnerId)),
      )
      .reduce((sum, share) => sum + share.percent, 0);
    return (bill.total * Math.max(0, 100 - outsidePercent)) / 100;
  },

  /**
   * The paid part of a bill in the viewer's budget: the whole bill
   * when the viewer's side paid it, nothing when the other side
   * did, and the borne portion when no payer is recorded.
   */
  viewerBudgetBillPortion(
    bill: Pick<UtilityBill, 'total' | 'splitRule' | 'partnerSharePercent' | 'paidBy' | 'paidDate'> & {
      paidByUserId?: number | null;
      splitParticipants?: SplitParticipant[] | null;
      privateOwnerUserId?: number | null;
      privateOwnerParticipant?: UtilityPrivateOwnerParticipant | null;
    },
    ctx: UtilityViewerContext,
  ): number {
    if (!hasSettlementDate(bill.paidDate)) return 0;
    if (!ctx.splitEnabled) return bill.total;
    const payerId = bill.paidByUserId != null ? Number(bill.paidByUserId) : null;
    const pureLegacy = !bill.splitParticipants?.length && !ctx.hasConfiguredParticipants;
    const isOutsidePayer = (id: number): boolean => {
      const member = ctx.members.find((m) => Number(m.id) === id);
      if (member?.role === 'partial') return true;
      return pureLegacy && ctx.partnerId != null && id === ctx.partnerId;
    };
    if (ctx.isPartial) {
      if (payerId != null) return payerId === ctx.viewerId ? bill.total : 0;
      if (bill.paidBy === 'partner') {
        return ctx.viewerId != null && ctx.viewerId === ctx.partnerId ? bill.total : 0;
      }
      if (bill.paidBy === 'household') return 0;
      return utilitiesCalculations.viewerUtilityPortion(bill, ctx);
    }
    if (payerId != null) return isOutsidePayer(payerId) ? 0 : bill.total;
    if (bill.paidBy === 'household') return bill.total;
    if (bill.paidBy === 'partner') return 0;
    return utilitiesCalculations.viewerUtilityPortion(bill, ctx);
  },

  splitRuleLabel(
    rule: UtilitySplitRule,
    onHouseholdSide: boolean,
    partnerSharePercent = 50,
  ): string {
    if (normalizeUtilitySplitRule(rule) === 'shared') {
      return `Közös ${splitRatioLabel(partnerSharePercent)}`;
    }
    if (utilitiesCalculations.isHouseholdPrivateRule(rule)) return onHouseholdSide ? 'Saját (te)' : 'Partner magán';
    return onHouseholdSide ? 'Partner magán' : 'Saját (te)';
  },

  payerSideLabel(
    paidBy: UtilityBill['paidBy'],
    labels: Pick<UtilitySplitLabels, 'onHouseholdSide' | 'householdPayerLabel' | 'partnerPayerLabel'>,
  ): string {
    const payer = normalizeUtilityPayer(paidBy);
    if (!payer) return 'Függőben';
    const householdPaid = payer === 'household';
    if (labels.onHouseholdSide) {
      return householdPaid ? labels.householdPayerLabel : labels.partnerPayerLabel;
    }
    return householdPaid ? labels.householdPayerLabel : labels.partnerPayerLabel;
  },

  /**
   * Who paid, as a person name: the recorded member when there is
   * one, otherwise the side's dynamic label (household / partner
   * name). Null when nobody is recorded as payer.
   */
  resolvePayerName(
    bill: Pick<UtilityBill, 'paidBy'> & { paidByUserId?: number | null },
    members: Array<Pick<UserProfile, 'id' | 'first_name' | 'last_name'>>,
    labels: Pick<UtilitySplitLabels, 'householdSideLabel' | 'partnerSideLabel'>,
  ): string | null {
    if (bill.paidByUserId) {
      const member = members.find((m) => Number(m.id) === Number(bill.paidByUserId));
      if (member) {
        return formatDisplayName(member.first_name, member.last_name) || labels.householdSideLabel;
      }
    }
    const payer = normalizeUtilityPayer(bill.paidBy);
    if (!payer) return null;
    return payer === 'household' ? labels.householdSideLabel : labels.partnerSideLabel;
  },

  /**
   * Preselected payer in the payment modal: the bill's recorded
   * payer, else the configured default payer, else the current user.
   * Only household members can be preselected.
   */
  defaultPayerUserId(input: {
    bill: Pick<UtilityBill, 'paidBy'> & { paidByUserId?: number | null };
    memberIds: number[];
    partnerId: number | null;
    configuredDefaultUserId: number | null;
    currentUserId: number | null;
  }): number | null {
    const isMember = (id: number | null | undefined): id is number =>
      id != null && input.memberIds.some((m) => Number(m) === Number(id));
    if (isMember(input.bill.paidByUserId)) return Number(input.bill.paidByUserId);
    if (normalizeUtilityPayer(input.bill.paidBy) === 'partner' && isMember(input.partnerId)) {
      return Number(input.partnerId);
    }
    if (isMember(input.configuredDefaultUserId)) return Number(input.configuredDefaultUserId);
    if (isMember(input.currentUserId)) return Number(input.currentUserId);
    return input.memberIds[0] ?? null;
  },

  /**
   * Payment save payload: the person, the date, and the derived side
   * for compatibility (the partner member is the partner side,
   * everyone else the household side).
   */
  buildPaymentPayload(
    payerUserId: number | null,
    paidDate: string,
    partnerId: number | null,
  ): { paidDate: string; paidByUserId: number | null; paidBy: UtilityPayer } {
    return {
      paidDate,
      paidByUserId: payerUserId,
      paidBy:
        payerUserId != null && partnerId != null && Number(payerUserId) === Number(partnerId)
          ? 'partner'
          : 'household',
    };
  },

  /** Unpay payload: date and payer (person and side) all clear. */
  buildUnpayPayload(): { paidDate: null; paidByUserId: null; paidBy: null } {
    return { paidDate: null, paidByUserId: null, paidBy: null };
  },

  /**
   * The ratio a month's shared bills use: the single per-bill ratio,
   * the household default when there are no shared bills, or mixed.
   */
  summarizeSplitRatio(
    bills: UtilityBill[],
    defaultPartnerSharePercent: number,
  ): { partnerSharePercent: number; mixed: boolean } {
    const ratios = new Set(
      bills
        .filter((b) => normalizeUtilitySplitRule(b.splitRule) === 'shared')
        .map((b) => billPartnerSharePercent(b)),
    );
    if (ratios.size === 1) return { partnerSharePercent: [...ratios][0], mixed: false };
    if (ratios.size > 1) {
      return { partnerSharePercent: normalizePartnerSharePercent(defaultPartnerSharePercent), mixed: true };
    }
    return { partnerSharePercent: normalizePartnerSharePercent(defaultPartnerSharePercent), mixed: false };
  },

  privateRuleOwnerLabel(
    rule: UtilitySplitRule,
    labels: Pick<UtilitySplitLabels, 'onHouseholdSide' | 'householdSideLabel' | 'partnerSideLabel'>,
  ): string {
    const isHouseholdPrivate = utilitiesCalculations.isHouseholdPrivateRule(rule);
    if (labels.onHouseholdSide) {
      return isHouseholdPrivate ? 'Te' : labels.partnerSideLabel;
    }
    return isHouseholdPrivate ? labels.householdSideLabel : 'Te';
  },

  resolveTemplates(household: UserProfile['household'] | null | undefined): UtilityTemplate[] {
    return resolveUtilityTemplates(household);
  },

  findMonthSettlement(
    settlements: UtilitySettlement[],
    year: number,
    month: number,
  ): UtilitySettlement | undefined {
    return settlements.find((s) => s.year === year && s.month === month);
  },

  buildSettlementOptions(
    onHouseholdSide: boolean,
    partnerSideLabel: string,
    householdSideLabel: string,
    partnerSharePercent = 50,
  ): UtilitySettlementOption[] {
    const partnerPct = normalizePartnerSharePercent(partnerSharePercent);
    void onHouseholdSide;
    return [
      {
        id: 'shared',
        title: `Közös költség (${100 - partnerPct}–${partnerPct}%)`,
        description: HELP.utilities.settlementShared,
        example: 'Villany, gáz, víz a közös háztartásban',
        icon: Users,
      },
      {
        id: 'household-private',
        title: `${householdSideLabel} fizeti egyedül`,
        description: HELP.utilities.settlementMine,
        example: 'Pl. saját előfizetés, csak a háztartás használja',
        icon: User,
      },
      {
        id: 'partner-private',
        title: `${partnerSideLabel} fizeti egyedül`,
        description: HELP.utilities.settlementPartner,
        example: 'Pl. a partner saját költsége — a háztartásnál csak nyilvántartás',
        icon: User,
      },
    ];
  },

  /**
   * Bill create/edit payload. Editing never clears the recorded
   * payment, and with the split disabled a new bill is shared while
   * an edited bill keeps its existing rule and ratio.
   */
  buildBillFormPayload(
    fields: UtilityBillFormFields,
    splitEnabled: boolean,
    existingBill?: UtilityBill | null,
  ): CreateUtilityBillPayload {
    const keepExistingRule = !splitEnabled && !!existingBill;
    const splitRule = keepExistingRule
      ? normalizeUtilitySplitRule(existingBill.splitRule)
      : normalizeUtilitySplitRule(fields.splitRule);
    return {
      type: fields.type,
      total: Number(fields.total),
      dueDate: fields.dueDate,
      splitRule,
      partnerSharePercent: normalizePartnerSharePercent(
        keepExistingRule
          ? existingBill.partnerSharePercent
          : (fields.partnerSharePercent ?? existingBill?.partnerSharePercent),
      ),
      // Shared: the participant list (null resets to the household
      // default). Private: no participants, the owner instead.
      splitParticipants: keepExistingRule
        ? (existingBill.splitParticipants ?? null)
        : splitRule === 'shared'
          ? fields.splitParticipants === undefined
            ? (existingBill?.splitParticipants ?? null)
            : normalizeSplitParticipants(fields.splitParticipants)
          : null,
      // Private bearer: a person or a group snapshot, never both.
      privateOwnerUserId: keepExistingRule
        ? (existingBill.privateOwnerUserId ?? null)
        : splitRule === 'shared' || fields.privateOwnerParticipant
          ? null
          : fields.privateOwnerUserId === undefined
            ? (existingBill?.privateOwnerUserId ?? null)
            : fields.privateOwnerUserId,
      privateOwnerParticipant: keepExistingRule
        ? (existingBill.privateOwnerParticipant ?? null)
        : splitRule === 'shared'
          ? null
          : fields.privateOwnerParticipant === undefined
            ? fields.privateOwnerUserId === undefined
              ? (existingBill?.privateOwnerParticipant ?? null)
              : null
            : normalizePrivateOwnerParticipant(fields.privateOwnerParticipant),
      paidBy: existingBill ? existingBill.paidBy : null,
      paidByUserId: existingBill ? existingBill.paidByUserId : null,
      paidDate: existingBill ? existingBill.paidDate : null,
      // Service/meter link and document fields survive an unrelated
      // edit; they are managed in the service editor / document flow.
      serviceId: existingBill?.serviceId ?? null,
      meterId: existingBill?.meterId ?? null,
      periodStart: existingBill?.periodStart ?? null,
      periodEnd: existingBill?.periodEnd ?? null,
      consumptionQuantity: existingBill?.consumptionQuantity ?? null,
      consumptionUnit: existingBill?.consumptionUnit ?? null,
      importQuantity: existingBill?.importQuantity ?? null,
      exportQuantity: existingBill?.exportQuantity ?? null,
      productionQuantity: existingBill?.productionQuantity ?? null,
      selfConsumptionQuantity: existingBill?.selfConsumptionQuantity ?? null,
      tariffName: existingBill?.tariffName ?? null,
      settlementMode: existingBill?.settlementMode ?? null,
      advanceAmount: existingBill?.advanceAmount ?? null,
      baseFee: existingBill?.baseFee ?? null,
      discountedQuantity: existingBill?.discountedQuantity ?? null,
      discountedUnitPrice: existingBill?.discountedUnitPrice ?? null,
      overLimitQuantity: existingBill?.overLimitQuantity ?? null,
      overLimitUnitPrice: existingBill?.overLimitUnitPrice ?? null,
      documentExtractionId: existingBill?.documentExtractionId ?? null,
    };
  },

  buildTemplateBillPayload(
    template: UtilityTemplate,
    year: number,
    month: number,
    defaultPartnerSharePercent = 50,
    defaultParticipants?: SplitParticipant[] | null,
  ): CreateUtilityBillPayload {
    const targetMonth = month.toString().padStart(2, '0');
    const targetYearMonth = `${year}-${targetMonth}`;
    const splitRule = normalizeUtilitySplitRule(template.split_rule);
    return {
      type: template.type,
      total: template.total,
      dueDate: `${targetYearMonth}-${String(template.due_day).padStart(2, '0')}`,
      splitRule,
      partnerSharePercent: normalizePartnerSharePercent(
        template.partner_share_percent,
        normalizePartnerSharePercent(defaultPartnerSharePercent),
      ),
      // A shared template bill snapshots the current default split;
      // a template with its own legacy ratio keeps that ratio.
      splitParticipants:
        splitRule === 'shared' && template.partner_share_percent == null
          ? normalizeSplitParticipants(defaultParticipants)
          : null,
      privateOwnerUserId: null,
      privateOwnerParticipant: null,
      paidBy: null,
      paidByUserId: null,
      paidDate: null,
    };
  },

  templateExistsForMonth(bills: UtilityBill[], type: string, yearMonthPrefix: string): boolean {
    return bills.some((b) => b.type === type && b.dueDate.startsWith(yearMonthPrefix));
  },

  resolveBalanceMetricAction(
    utilitySplitEnabled: boolean,
    isAdmin: boolean,
    monthSettlement: UtilitySettlement | undefined,
    rawNetBalance: number,
  ): 'settle' | 'unsettle' | null {
    if (!utilitySplitEnabled || !isAdmin) return null;
    if (monthSettlement) return 'unsettle';
    if (rawNetBalance !== 0) return 'settle';
    return null;
  },

  buildSettlementNotification(settlement: UtilitySettlement): string {
    return settlement.direction === 'partner_pays_household'
      ? `Elszámolás rögzítve — bevétel és egyenleg +${formatHUF(settlement.amount)}`
      : `Elszámolás rögzítve — kiadás és egyenleg −${formatHUF(settlement.amount)}`;
  },

  /**
   * Hero/KPI figures for one month. "Paid" follows the same rule as the
   * status cell: with split enabled a payer must be recorded, otherwise a
   * paid date. Overdue is the past-due subset of unpaid, never extra money.
   */
  summarizeMonth(
    bills: UtilityBill[],
    splitEnabled: boolean,
    today?: string,
  ): UtilityMonthSummary {
    const summary: UtilityMonthSummary = {
      total: 0,
      paidTotal: 0,
      unpaidTotal: 0,
      overdueTotal: 0,
      paidCount: 0,
      unpaidCount: 0,
      overdueCount: 0,
      totalCount: bills.length,
      nextUnpaid: undefined,
    };
    for (const bill of utilitiesCalculations.sortBillsByDueDate(bills)) {
      summary.total += bill.total;
      if (utilitiesCalculations.isBillUnsettled(bill, splitEnabled)) {
        summary.unpaidTotal += bill.total;
        summary.unpaidCount += 1;
        summary.nextUnpaid ??= bill;
        if (utilitiesCalculations.isBillOverdue(bill, { splitEnabled, today })) {
          summary.overdueTotal += bill.total;
          summary.overdueCount += 1;
        }
      } else {
        summary.paidTotal += bill.total;
        summary.paidCount += 1;
      }
    }
    return summary;
  },

  buildMetricStrip(ctx: UtilityMetricContext): MetricItem[] {
    const paidPercent = ctx.totalCount > 0 ? Math.round((ctx.paidCount / ctx.totalCount) * 100) : 0;

    if (ctx.utilitySplitEnabled) {
      return [
        {
          label: ctx.monthSettlement
            ? 'Elszámolás'
            : ctx.rawNetBalance === 0
              ? 'Nincs tartozás'
              : ctx.rawNetBalance > 0
                ? `${ctx.counterpartyLabel} tartozik`
                : 'Te tartozol',
          value: ctx.monthSettlement
            ? 'Rendezve'
            : ctx.rawNetBalance === 0
              ? 'Kvitt'
              : formatHUF(Math.abs(ctx.rawNetBalance)),
          info: HELP.utilities.balance,
          hint: ctx.monthSettlement
            ? formatDate(ctx.monthSettlement.settledAt)
            : ctx.mixedRatio
              ? 'Közös számlák számlánként eltérő arányban'
              : `Közös számlák ${splitRatioLabel(ctx.partnerSharePercent ?? 50)} arányban`, 
          icon: ArrowLeftRight,
          tone:
            ctx.monthSettlement || ctx.rawNetBalance === 0
              ? 'success'
              : ctx.rawNetBalance > 0
                ? 'success'
                : 'danger',
          emphasis: true,
        },
        {
          label: 'Te fizettél',
          value: formatHUF(ctx.wePaidGrandTotal),
          info: HELP.utilities.wePaid,
          hint: `${ctx.counterpartyLabel} tartozása: ${formatHUF(ctx.partnerOwesUsTotal)}`,
          icon: Receipt,
          tone: 'primary',
        },
        {
          label: `${ctx.counterpartyLabel} fizetett`,
          value: formatHUF(ctx.partnerPaidGrandTotal),
          info: HELP.utilities.partnerPaid,
          hint: `Te tartozol: ${formatHUF(ctx.weOwePartnerTotal)}`,
          icon: Receipt,
          tone: 'info',
        },
        {
          label: 'Készültség',
          value: `${paidPercent}%`,
          info: HELP.utilities.readiness,
          hint: `${ctx.paidCount}/${ctx.totalCount} kifizetve`,
          icon: CheckCircle,
          tone: paidPercent === 100 ? 'success' : paidPercent > 50 ? 'warning' : 'default',
        },
      ];
    }

    return [
      {
        label: 'Havi összes',
        value: formatHUF(ctx.filteredBills.reduce((s, b) => s + b.total, 0)),
        info: HELP.utilities.totalBills,
        hint: 'Tárgyhavi összes',
        icon: Receipt,
        tone: 'primary',
      },
      {
        label: 'Kifizetve',
        value: formatHUF(ctx.filteredBills.filter((b) => !!b.paidDate).reduce((s, b) => s + b.total, 0)),
        info: HELP.utilities.paid,
        hint: 'Kiegyenlített számlák',
        icon: CheckCircle,
        tone: 'success',
      },
      {
        label: 'Várakozik',
        value: formatHUF(ctx.filteredBills.filter((b) => !b.paidDate).reduce((s, b) => s + b.total, 0)),
        info: HELP.utilities.waiting,
        hint: 'Függőben lévő',
        icon: Clock,
        tone: 'warning',
      },
      {
        label: 'Készültség',
        value: `${paidPercent}%`,
        info: HELP.utilities.readiness,
        hint: `${ctx.paidCount}/${ctx.totalCount} tétel`,
        icon: CheckCircle,
        tone: paidPercent === 100 ? 'success' : 'default',
      },
    ];
  }
};
