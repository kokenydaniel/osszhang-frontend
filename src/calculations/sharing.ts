import type {
  HouseholdSharingUpdate,
  SettlementBalance,
  SharingMember,
  SharingMode,
  SharingRule,
  UtilitySplitSettlement,
} from '@/types/sharing';

/**
 * Pure labels and display math for the household pot ("kassza") sharing:
 * mode/rule wording, the settlement balance sentence and the save payload.
 * No fetching and no formatting of money here — callers pass a formatter.
 */

export interface SharingModeOption {
  mode: SharingMode;
  title: string;
  description: string;
  example: string;
}

export const SHARING_MODE_OPTIONS: SharingModeOption[] = [
  {
    mode: 'fully_shared',
    title: 'Teljesen közös',
    description:
      'Minden pénz egy közös kasszában van. Semmi nem változik a mostani működéshez képest, és tételenként sem kell választanod.',
    example: 'Bármelyikőtök fizet a boltban, a közös pénzből megy.',
  },
  {
    mode: 'separate',
    title: 'Külön kassza',
    description:
      'Külön pénzkezelés: minden kiadásnál megadod, ki fizette és ki viseli. A különbséget az elszámolás mutatja meg.',
    example: 'Az egyikőtök fizeti a bevásárlást, de fele-fele viselitek.',
  },
  {
    mode: 'partial',
    title: 'Részben közös fix hozzájárulás',
    description:
      'Mindenki fix összeget tesz be havonta a közösbe, a közös költségek ebből mennek. A saját költés külön marad.',
    example: 'Mindketten betesztek egy fix összeget, a rezsi és a bevásárlás abból megy.',
  },
];

export interface SharingRuleOption {
  value: SharingRule;
  label: string;
}

export const SHARING_RULE_OPTIONS: SharingRuleOption[] = [
  { value: 'equal', label: 'Fele-fele' },
  { value: 'income', label: 'Jövedelemarányos' },
  { value: 'fixed', label: 'Fix hozzájárulás arányában' },
  { value: 'own', label: 'Saját' },
];

/** Empty value in the transaction form: use the category's rule. */
export const CATEGORY_RULE_VALUE = '';

export interface TransactionSharingRuleOption {
  value: SharingRule | typeof CATEGORY_RULE_VALUE;
  label: string;
}

export const TRANSACTION_SHARING_RULE_OPTIONS: TransactionSharingRuleOption[] = [
  { value: CATEGORY_RULE_VALUE, label: 'Kategória szabálya' },
  ...SHARING_RULE_OPTIONS,
];

export const DEFAULT_SHARING_MODE: SharingMode = 'fully_shared';
export const DEFAULT_SHARING_RULE: SharingRule = 'equal';

export function isSharingMode(value: unknown): value is SharingMode {
  return value === 'fully_shared' || value === 'separate' || value === 'partial';
}

/**
 * Read-side tolerance: the backend mode is `partial`, but older payloads may
 * carry `partial_shared` / `partially_shared`. Unknown values fall back to
 * the fully shared default so the UI never breaks on a new mode string.
 */
export function normalizeSharingMode(value: unknown): SharingMode {
  if (value === 'partial_shared' || value === 'partially_shared') return 'partial';
  return isSharingMode(value) ? value : DEFAULT_SHARING_MODE;
}

export function isSharingRule(value: unknown): value is SharingRule {
  return value === 'equal' || value === 'income' || value === 'fixed' || value === 'own';
}

export function sharingModeLabel(mode: SharingMode): string {
  return SHARING_MODE_OPTIONS.find((option) => option.mode === mode)?.title ?? mode;
}

export function sharingRuleLabel(rule: SharingRule | null | undefined): string {
  if (!rule) return 'Kategória szabálya';
  return SHARING_RULE_OPTIONS.find((option) => option.value === rule)?.label ?? rule;
}

/** Members who take part in the pot; partial participants only share utilities. */
export function sharingMembers(members: SharingMember[]): SharingMember[] {
  return members.filter((member) => member.role !== 'partial');
}

/** Parse a Ft amount typed by the user ("350 000", "350000,5") to a whole Ft. */
export function parseAmountInput(value: string | number | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  }
  const cleaned = (value ?? '').replace(/[\s\u00a0]/g, '').replace(',', '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
}

/** Input value for a saved amount; 0 / missing shows as an empty field. */
export function amountInputValue(amount: number | null | undefined): string {
  return amount && amount > 0 ? String(Math.round(amount)) : '';
}

/**
 * Hungarian dative for a name: "Anna" -> "Annának", "Péter" -> "Péternek".
 * The suffix follows the last vowel of the name (back vowel -> -nak,
 * front vowel -> -nek); a final a/e lengthens before the suffix.
 */
export function hungarianDative(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return trimmed;
  const vowels = [...trimmed.toLowerCase()].filter((ch) =>
    'aáeéiíoóöőuúüű'.includes(ch),
  );
  const lastVowel = vowels[vowels.length - 1] ?? 'a';
  const suffix = 'aáoóuú'.includes(lastVowel) ? 'nak' : 'nek';
  if (trimmed.endsWith('a')) return `${trimmed.slice(0, -1)}á${suffix}`;
  if (trimmed.endsWith('e')) return `${trimmed.slice(0, -1)}é${suffix}`;
  return `${trimmed}${suffix}`;
}

/** "Anna tartozik Péternek: 12 500 Ft" — formatter supplied by the caller. */
export function settlementBalanceLabel(
  balance: Pick<SettlementBalance, 'from_name' | 'to_name' | 'amount'>,
  formatAmount: (amount: number) => string,
): string {
  return `${balance.from_name} tartozik ${hungarianDative(balance.to_name)}: ${formatAmount(balance.amount)}`;
}

/** Biggest debt first, then by names, so the list is stable between loads. */
export function sortSettlementBalances(
  balances: SettlementBalance[],
): SettlementBalance[] {
  return [...balances].sort(
    (a, b) =>
      b.amount - a.amount ||
      a.from_name.localeCompare(b.from_name, 'hu') ||
      a.to_name.localeCompare(b.to_name, 'hu'),
  );
}

/** Sum of all open debts (the netting display total). */
export function totalSettlementAmount(balances: SettlementBalance[]): number {
  return balances.reduce(
    (sum, balance) => sum + (balance.amount > 0 ? balance.amount : 0),
    0,
  );
}

export interface SharingFormState {
  mode: SharingMode;
  /** Household categories shown in the panel, in display order. */
  categories: string[];
  categoryRules: Record<string, SharingRule>;
  members: SharingMember[];
  /** userId -> typed income text. */
  memberIncomes: Record<string, string>;
  /** userId -> typed fixed contribution text. */
  fixedContributions: Record<string, string>;
}

/**
 * Build the PUT /household/sharing body from the panel state: every shown
 * category gets a rule (default fele-fele), amounts are whole Ft, and
 * partial participants are left out of the pot amounts.
 */
export function buildSharingUpdate(state: SharingFormState): HouseholdSharingUpdate {
  const category_rules: Record<string, SharingRule> = {};
  for (const category of state.categories) {
    const name = category.trim();
    if (!name) continue;
    const rule = state.categoryRules[name];
    category_rules[name] = isSharingRule(rule) ? rule : DEFAULT_SHARING_RULE;
  }

  const member_incomes: Record<string, number> = {};
  const fixed_contributions: Record<string, number> = {};
  for (const member of sharingMembers(state.members)) {
    const key = String(member.id);
    member_incomes[key] = parseAmountInput(state.memberIncomes[key]);
    fixed_contributions[key] = parseAmountInput(state.fixedContributions[key]);
  }

  return {
    mode: state.mode,
    category_rules,
    member_incomes,
    fixed_contributions,
  };
}

/**
 * Extra fields for a transaction create/update. Fully shared households and
 * incomes send nothing, so their payload stays exactly as before; otherwise
 * the payer and the bearing rule go along (null rule = category rule).
 */
export function transactionSharingFields(input: {
  mode: SharingMode | null | undefined;
  type: 'income' | 'expense';
  payerUserId: number | null | undefined;
  sharingRule: SharingRule | typeof CATEGORY_RULE_VALUE | null | undefined;
}): { payerUserId: number | null; sharingRule: SharingRule | null } | Record<string, never> {
  if (!input.mode || input.mode === 'fully_shared' || input.type !== 'expense') {
    return {};
  }
  return {
    payerUserId: input.payerUserId ?? null,
    sharingRule: isSharingRule(input.sharingRule) ? input.sharingRule : null,
  };
}

/** No utility split (old backend, or split not configured). */
export function emptyUtilitySplit(): UtilitySplitSettlement {
  return {
    enabled: false,
    partner: null,
    partner_share_percent: 50,
    participants: [],
    open_months: [],
    total_net_amount: 0,
  };
}

/** One aggregated utility transfer across the open months. */
export interface UtilityTransferLine {
  /** Null when that side is a group participant (see the name). */
  fromUserId: number | null;
  fromName: string;
  toUserId: number | null;
  toName: string;
  amount: number;
}

/**
 * The open months' utility transfers merged by payer/payee pair,
 * biggest first. A partial viewer only ever sees transfers they
 * take part in.
 */
/**
 * The household-side participant name from the configured list: the
 * one participant who is not the partner (a group, typically), so
 * dashboard wording names them instead of a generic household.
 * Null when there is no single household-side participant.
 */
export function utilityHouseholdSideName(
  utilitySplit: UtilitySplitSettlement | null | undefined,
): string | null {
  const participants = utilitySplit?.participants ?? [];
  const partnerId = utilitySplit?.partner?.id ?? null;
  const householdSide = participants.filter(
    (p) =>
      partnerId == null ||
      (p.user_id !== partnerId &&
        !(p.member_user_ids ?? []).includes(partnerId)),
  );
  return householdSide.length === 1 ? householdSide[0].name : null;
}

/** Rename one recorded transfer side to today's configured participant. */
function canonicalUtilitySideName(
  utilitySplit: UtilitySplitSettlement,
  userId: number | null,
  name: string,
): { userId: number | null; name: string } {
  const participants = utilitySplit.participants ?? [];
  const byUser =
    userId != null
      ? participants.find(
          (p) =>
            p.user_id === userId ||
            (p.member_user_ids ?? []).includes(userId),
        )
      : undefined;
  if (byUser) return { userId: byUser.user_id, name: byUser.name };
  if (userId == null && name === 'Háztartás') {
    const householdSide = utilityHouseholdSideName(utilitySplit);
    if (householdSide) return { userId: null, name: householdSide };
  }
  return { userId, name };
}

export function utilitySplitTransfers(
  utilitySplit: UtilitySplitSettlement | null | undefined,
  viewer?: { viewerId: number | null; isPartial: boolean },
): UtilityTransferLine[] {
  if (!utilitySplit?.enabled) return [];
  const byPair = new Map<string, UtilityTransferLine>();
  for (const month of utilitySplit.open_months) {
    for (const transfer of month.transfers ?? []) {
      if (
        viewer?.isPartial &&
        viewer.viewerId != null &&
        transfer.from_user_id !== viewer.viewerId &&
        transfer.to_user_id !== viewer.viewerId
      ) {
        continue;
      }
      const from = canonicalUtilitySideName(
        utilitySplit,
        transfer.from_user_id,
        transfer.from_name,
      );
      const to = canonicalUtilitySideName(
        utilitySplit,
        transfer.to_user_id,
        transfer.to_name,
      );
      const key = `${from.userId ?? from.name}->${to.userId ?? to.name}`;
      const existing = byPair.get(key);
      if (existing) existing.amount += transfer.amount;
      else {
        byPair.set(key, {
          fromUserId: from.userId,
          fromName: from.name,
          toUserId: to.userId,
          toName: to.name,
          amount: transfer.amount,
        });
      }
    }
  }
  return [...byPair.values()]
    .filter((t) => t.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.fromName.localeCompare(b.fromName, 'hu'));
}

/** "Anna ad Bencének: 12 980 Ft" — formatter supplied by the caller. */
export function utilityTransferLabel(
  transfer: UtilityTransferLine,
  formatAmount: (amount: number) => string,
): string {
  return `${transfer.fromName} ad ${hungarianDative(transfer.toName)}: ${formatAmount(transfer.amount)}`;
}

/**
 * Is there an open utility ("rezsi") split balance to show? Enabled
 * with a partner and either a non-zero net total or open months
 * (months can offset each other to a zero total and still be open).
 */
export function hasOpenUtilitySplit(
  utilitySplit: UtilitySplitSettlement | null | undefined,
): boolean {
  if (!utilitySplit?.enabled) return false;
  if (!utilitySplit.partner && !(utilitySplit.participants?.length)) return false;
  return (
    utilitySplit.total_net_amount !== 0 ||
    utilitySplit.open_months.length > 0 ||
    utilitySplitTransfers(utilitySplit).length > 0
  );
}

/**
 * "Anna tartozik a háztartásnak (rezsi): 12 500 Ft" — or the household
 * owing the partner when the net total is negative. Null when there is
 * nothing open. Formatter supplied by the caller.
 */
export function utilitySplitBalanceLabel(
  utilitySplit: UtilitySplitSettlement | null | undefined,
  formatAmount: (amount: number) => string,
): string | null {
  if (!hasOpenUtilitySplit(utilitySplit) || !utilitySplit?.partner) return null;
  const total = utilitySplit.total_net_amount;
  const partnerPct = Math.min(100, Math.max(0, utilitySplit.partner_share_percent ?? 50));
  const participants = utilitySplit.participants ?? [];
  const ratio =
    participants.length > 2 || participants.some((p) => p.user_id == null)
      ? ` · alapmegosztás: ${participants.map((p) => `${p.name} ${p.percent}%`).join(' · ')}`
      : ` · közös számlák ${100 - partnerPct}/${partnerPct} arányban`;
  const householdSide = utilityHouseholdSideName(utilitySplit);
  if (total > 0) {
    return householdSide
      ? `${utilitySplit.partner.name} tartozik ${hungarianDative(householdSide)} (rezsi): ${formatAmount(total)}${ratio}`
      : `${utilitySplit.partner.name} tartozik a háztartásnak (rezsi): ${formatAmount(total)}${ratio}`;
  }
  if (total < 0) {
    return householdSide
      ? `${householdSide} tartozik ${utilitySplit.partner.name} felé (rezsi): ${formatAmount(-total)}${ratio}`
      : `A háztartás tartozik ${utilitySplit.partner.name} felé (rezsi): ${formatAmount(-total)}${ratio}`;
  }
  return 'Rezsi: nyitott hónapok vannak, összesen nincs tartozás.';
}

/** One open month's direction, same sign rule as the total. */
export function utilitySplitMonthLabel(
  month: {
    net_amount: number;
    transfers?: Array<{
      from_user_id: number | null;
      from_name: string;
      to_user_id: number | null;
      to_name: string;
      amount: number;
    }>;
  },
  partnerName: string,
  formatAmount: (amount: number) => string,
  householdSideName?: string | null,
): string {
  if (month.transfers && month.transfers.length > 0) {
    return month.transfers
      .map((t) =>
        utilityTransferLabel(
          {
            fromUserId: t.from_user_id,
            fromName:
              t.from_user_id == null && t.from_name === 'Háztartás' && householdSideName
                ? householdSideName
                : t.from_name,
            toUserId: t.to_user_id,
            toName:
              t.to_user_id == null && t.to_name === 'Háztartás' && householdSideName
                ? householdSideName
                : t.to_name,
            amount: t.amount,
          },
          formatAmount,
        ),
      )
      .join(' · ');
  }
  if (month.net_amount > 0) {
    return householdSideName
      ? `${partnerName} tartozik ${hungarianDative(householdSideName)}: ${formatAmount(month.net_amount)}`
      : `${partnerName} tartozik a háztartásnak: ${formatAmount(month.net_amount)}`;
  }
  if (month.net_amount < 0) {
    return householdSideName
      ? `${householdSideName} tartozik ${partnerName} felé: ${formatAmount(-month.net_amount)}`
      : `A háztartás tartozik ${partnerName} felé: ${formatAmount(-month.net_amount)}`;
  }
  return 'Kvitt';
}

/**
 * Dashboard visibility for the settlement panel: fully shared households
 * with nothing open and no history get no panel at all (no clutter);
 * everyone else sees it collapsed with the total in the summary row.
 * An open utility split shows the panel even in fully shared mode —
 * the rezsi debt is separate from the kassza.
 */
export function shouldShowSettlementPanel(
  mode: SharingMode,
  totalDebt: number,
  historyCount: number,
  utilitySplitOpen = false,
): boolean {
  if (utilitySplitOpen) return true;
  if (mode === 'fully_shared' && totalDebt <= 0 && historyCount <= 0) return false;
  return true;
}
