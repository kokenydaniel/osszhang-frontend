import { formatDate, formatHUF, compareDates, hasSettlementDate, isDueOverdue } from '@/utils';
import { resolveEffectiveBalance } from '@/calculations/bank-sync';
import type { BankSyncStatus } from '@/types/bank';
import { isUpcomingWithinDays } from '@/helpers/debt-budget';
import { dayjs, formatTodayLong, toDayjs } from '@/utils/dates';
import { utilitiesCalculations } from '@/calculations/utilities';
import { metersCalculations } from '@/calculations/meters';
import { savingsCalculations } from '@/calculations/savings';
import { toHuf } from '@/utils/money';
import { isSavingsGoalTransaction } from '@/types';
import { HELP } from '@/config/help';
import type { MetricItem } from '@/components/design';
import type { CashTransaction, LedgerEntry, UtilityBill } from '@/types';
import { budgetCalculations } from '@/calculations/budget';
import {
  Wallet,
  TrendingUp,
  Users,
  AlertCircle,
  TrendingDown,
  ReceiptText,
  PiggyBank,
  Sun,
  Sunset,
  Moon,
} from 'lucide-react';
import type {
  DashboardChartPoint,
  DashboardConsumptionItem,
  DashboardInvestmentPayout,
  DashboardSnapshotInput,
  DashboardUnpaidItem,
} from '@/helpers/dashboard-types';

export function dashboardGreeting(): { greeting: string; GreetingIcon: typeof Sun } {
  const hour = dayjs().hour();
  if (hour >= 5 && hour < 12) return { greeting: 'Jó reggelt', GreetingIcon: Sun };
  if (hour >= 12 && hour < 18) return { greeting: 'Jó napot', GreetingIcon: Sun };
  if (hour >= 18 && hour < 21) return { greeting: 'Jó estét', GreetingIcon: Sunset };
  return { greeting: 'Jó éjszakát', GreetingIcon: Moon };
}

function monthPrefix(year: number, month: number): string {
  return `${year}-${month.toString().padStart(2, '0')}`;
}

function expenseRemaining(tx: import('@/types').CashTransaction): number {
  if (!tx.isBudget) return tx.amount;
  const spent = -(tx.subItems?.reduce((acc: number, si: LedgerEntry) => acc + si.amount, 0) ?? 0);
  return Math.max(0, tx.amount - spent);
}

function buildSparkline(
  transactions: DashboardSnapshotInput['transactions'],
  bills: DashboardSnapshotInput['bills'],
  orders: DashboardSnapshotInput['orders'],
  onHouseholdSide: boolean,
  utilitySplitEnabled: boolean,
  exchangeRates: Record<string, number>,
): { spending: number[]; income: number[]; business: number[] } {
  const spending: number[] = [];
  const income: number[] = [];
  const business: number[] = [];
  const now = dayjs();

  for (let i = 5; i >= 0; i--) {
    const prefix = now.subtract(i, 'month').startOf('month').format('YYYY-MM');
    spending.push(
      transactions
        .filter(
          (t) => t.type === 'expense' && !t.isReserve && t.dueDate.startsWith(prefix) && t.paidDate,
        )
        .reduce((s, t) => s + toHuf(t.amount, t.currency, exchangeRates), 0) +
        bills
          .filter((b) => b.dueDate.startsWith(prefix) && b.paidDate)
          .reduce((s, b) => s + utilitiesCalculations.ourUtilityPortion(b, onHouseholdSide, utilitySplitEnabled), 0),
    );
    income.push(
      transactions
        .filter(
          (t) =>
            t.type === 'income' &&
            !t.isReserve &&
            !isSavingsGoalTransaction(t) &&
            t.dueDate.startsWith(prefix) &&
            t.paidDate,
        )
        .reduce((s, t) => s + toHuf(t.amount, t.currency, exchangeRates), 0),
    );
    business.push(orders.filter((o) => o.date.startsWith(prefix)).reduce((s, o) => s + o.amount, 0));
  }

  return { spending, income, business };
}


// ---------------------------------------------------------------------------
// Live bank-sync balance source (dashboard-wide single wording)
// ---------------------------------------------------------------------------

export interface DashboardBankState {
  /** Null while loading, on load failure, or when not fetched. */
  status: BankSyncStatus | null;
  loading: boolean;
}

export interface DashboardBalanceSource {
  kind:
    | 'loading'
    | 'unknown'
    | 'bank'
    | 'manual-override'
    | 'manual-no-bank-balance'
    | 'expired'
    | 'error'
    | 'disconnected'
    | 'not-configured';
  /** Balance the dashboard calculations must use right now. */
  effectiveBalance: number;
  manualBalance: number;
  bankBalance: number | null;
  /** bank - manual; null when the bank balance is unknown. */
  difference: number | null;
  /** Connected bank name, only ever from the live status payload. */
  aspspName: string | null;
  /** e.g. "Banki egyenleg · <bank>" / "Kézi egyenleg" / "Aktuális egyenleg". */
  label: string;
  /** Lower-case form for formulas: "banki egyenleg" / "kézi egyenleg" / "egyenleg". */
  shortLabel: string;
  /** One-line status under the amount. */
  hint: string;
  /** Full sentence for the "Hogyan jön ki?" explanation. */
  explanation: string;
  tone: 'success' | 'warning' | 'danger' | 'default';
}

/**
 * Single source of truth for how the dashboard names the balance.
 * "Bank nincs összekötve" may only appear when the live status really
 * says disconnected; loading / failed loads stay neutral instead of
 * claiming a manual, unconnected balance.
 */
export function dashboardBalanceSource(
  bankState: DashboardBankState,
  manualBalance: number,
): DashboardBalanceSource {
  const { status, loading } = bankState;
  const connection = status?.connection ?? null;
  const effective = resolveEffectiveBalance({
    status: status?.status ?? null,
    bankBalance: connection?.bankBalance ?? null,
    manualBalance,
    manualOverride: connection?.manualOverride ?? false,
  });
  const base = {
    effectiveBalance: effective.amount,
    manualBalance,
    bankBalance: connection?.bankBalance ?? null,
    difference: connection?.difference ?? null,
    aspspName: connection?.aspspName ?? null,
  };
  const lastSynced = connection?.lastSyncedAt
    ? `utolsó szinkron: ${formatDate(connection.lastSyncedAt)}`
    : null;

  if (loading && !status) {
    return {
      ...base,
      kind: 'loading',
      label: 'Aktuális egyenleg',
      shortLabel: 'egyenleg',
      hint: 'banki szinkron ellenőrzése…',
      explanation:
        'Az egyenleg forrásának ellenőrzése folyamatban van; amint megérkezik a banki szinkron állapota, ez a felirat és az összeg ahhoz igazodik.',
      tone: 'default',
    };
  }
  if (!status) {
    return {
      ...base,
      kind: 'unknown',
      label: 'Aktuális egyenleg',
      shortLabel: 'egyenleg',
      hint: 'az egyenleg forrása most nem ellenőrizhető',
      explanation:
        'A banki szinkron állapotát most nem sikerült lekérdezni, ezért a kézzel megadott egyenleg számít. Ez nem jelenti azt, hogy a bank nincs összekötve.',
      tone: 'warning',
    };
  }

  switch (status.status) {
    case 'connected': {
      const bankName = connection?.aspspName ?? null;
      if (effective.source === 'bank') {
        const diff =
          base.difference !== null && base.difference !== 0
            ? ` A kézi egyenleg ${formatHUF(manualBalance)}, az eltérés ${formatHUF(base.difference)} (banki − kézi).`
            : ` A kézi egyenleg is ${formatHUF(manualBalance)}, egyezik a bankival.`;
        return {
          ...base,
          kind: 'bank',
          label: bankName ? `Banki egyenleg · ${bankName}` : 'Banki egyenleg',
          shortLabel: 'banki egyenleg',
          hint: [bankName ? `${bankName} összekötve` : 'bank összekötve', lastSynced]
            .filter(Boolean)
            .join(' · '),
          explanation: `Az egyenleg a csatlakoztatott banktól frissül${bankName ? ` (${bankName})` : ''}${lastSynced ? `, ${lastSynced}` : ''}, ezért a számok banki egyeztetéssel készülnek.${diff} A Költségvetés oldalon a kézi egyenleg bármikor felülírhatja.`,
          tone: 'success',
        };
      }
      if (connection?.manualOverride) {
        return {
          ...base,
          kind: 'manual-override',
          label: 'Kézi egyenleg',
          shortLabel: 'kézi egyenleg',
          hint: bankName
            ? `${bankName} összekötve · kézi egyenleg számít, a banki csak tájékoztató`
            : 'bank összekötve · kézi egyenleg számít, a banki csak tájékoztató',
          explanation: `A bank össze van kötve${bankName ? ` (${bankName})` : ''}, de a „Kézi egyenleg használata" kapcsoló be van kapcsolva, ezért a kézi egyenleg (${formatHUF(manualBalance)}) számít, a banki egyenleg${base.bankBalance !== null ? ` (${formatHUF(base.bankBalance)})` : ''} csak tájékoztató. A kapcsoló a Költségvetés oldalon állítható.`,
          tone: 'warning',
        };
      }
      return {
        ...base,
        kind: 'manual-no-bank-balance',
        label: 'Kézi egyenleg',
        shortLabel: 'kézi egyenleg',
        hint: bankName
          ? `${bankName} összekötve · banki egyenleg még nincs lekérdezve`
          : 'bank összekötve · banki egyenleg még nincs lekérdezve',
        explanation: `A bank össze van kötve${bankName ? ` (${bankName})` : ''}, de banki egyenleg még nincs lekérdezve, ezért addig a kézi egyenleg (${formatHUF(manualBalance)}) számít.`,
        tone: 'warning',
      };
    }
    case 'expired':
      return {
        ...base,
        kind: 'expired',
        label: 'Kézi egyenleg',
        shortLabel: 'kézi egyenleg',
        hint: 'lejárt banki hozzájárulás · újra összekapcsolás kell',
        explanation: `A banki hozzájárulás lejárt${connection?.consentValidUntil ? ` (${formatDate(connection.consentValidUntil)})` : ''}, ezért újra a kézi egyenleg számít, amíg a bankot újra össze nem kapcsolod a Költségvetés oldalon.`,
        tone: 'danger',
      };
    case 'error':
      return {
        ...base,
        kind: 'error',
        label: 'Kézi egyenleg',
        shortLabel: 'kézi egyenleg',
        hint: 'banki szinkron hiba · kézi egyenleg számít',
        explanation:
          'A banki szinkron hibába ütközött, ezért addig a kézi egyenleg számít. A Költségvetés oldalon újrapróbálható a szinkron.',
        tone: 'danger',
      };
    case 'disconnected':
      return {
        ...base,
        kind: 'disconnected',
        label: 'Kézi egyenleg',
        shortLabel: 'kézi egyenleg',
        hint: 'kézi rögzítés · bank nincs összekötve, banki egyeztetés nincs',
        explanation:
          'Bank nincs összekötve, banki egyeztetés nincs: ha a kézi egyenleg elavult, minden ebből induló szám ugyanannyit téved. A Költségvetés oldalon írható át, és ott kapcsolható össze a bank is.',
        tone: 'warning',
      };
    case 'not_configured':
      return {
        ...base,
        kind: 'not-configured',
        label: 'Kézi egyenleg',
        shortLabel: 'kézi egyenleg',
        hint: 'kézi rögzítés · banki szinkron nincs beállítva',
        explanation:
          'A banki szinkron még nincs beállítva, ezért a kézi egyenleg számít, banki egyeztetés nincs. A beállítás lépései a Költségvetés oldalon vannak.',
        tone: 'warning',
      };
  }
}

/**
 * Re-point the primary metric strip at the live balance source. The
 * snapshot is computed from the manual balance (the page hook has no
 * bank status), so the balance metric takes the effective amount and
 * "Még elkölthető" shifts by the same delta — exactly how the budget
 * page recomputes it from the effective balance.
 */
export function withDashboardBankBalance(
  metrics: MetricItem[],
  amounts: { manualBalance: number; disposableRemaining: number },
  bankState: DashboardBankState,
): MetricItem[] {
  const source = dashboardBalanceSource(bankState, amounts.manualBalance);
  const delta = source.effectiveBalance - amounts.manualBalance;
  return metrics.map((metric) => {
    if (metric.label === 'Aktuális egyenleg' || metric.label === 'Kézi egyenleg') {
      return {
        ...metric,
        label: source.label,
        value: formatHUF(source.effectiveBalance),
        hint: source.hint,
      };
    }
    if (metric.label === 'Még elkölthető') {
      const remaining = amounts.disposableRemaining + delta;
      return {
        ...metric,
        value: formatHUF(remaining),
        hint: `${source.shortLabel} − fizetendő − tartalék`,
        tone: remaining >= 0 ? ('success' as const) : ('danger' as const),
      };
    }
    return metric;
  });
}


// ---------------------------------------------------------------------------
// "Miért ennyi a pénzünk?" — current-month money waterfall
// ---------------------------------------------------------------------------

export interface DashboardMoneyBucket {
  id: string;
  label: string;
  /** Money out of the spending balance; negative = net money back (refund/withdrawal). */
  amount: number;
}

export interface DashboardMoneyWaterfallInput {
  /** Effective (bank or manual) balance right now. */
  currentBalance: number;
  /** Month income rows (incl. synced rental income); only received ones count. */
  incomes: CashTransaction[];
  /**
   * Month expense composition exactly as the budget/dashboard cashflow
   * builds it: recorded expenses + savings-goal rows + debt installments
   * + insurance premiums, reserves excluded. Debt duplicates are removed
   * here, so a raw composition is safe to pass.
   */
  expenses: CashTransaction[];
  /** Month reserve rows; only paid ones have left / been locked away. */
  reserves: CashTransaction[];
  /** Month utility bills; the paid portion comes from the caller. */
  bills: UtilityBill[];
  getBillPaidPortion: (bill: UtilityBill) => number;
  /**
   * Virtual debt-installment rows, used only to recognise a real recorded
   * debt payment as a törlesztés instead of a plain category expense.
   */
  debtInstallments?: CashTransaction[];
  /** Még fizetendő this month (stillExpected from the decision figures). */
  stillPayable: number;
  /** All month reserves, paid + unpaid (the még-elkölthető deduction). */
  reservesTotal: number;
  exchangeRates: Record<string, number>;
}

export interface DashboardMoneyWaterfall {
  /**
   * NOT a recorded opening balance: current − income received + outflows.
   * It absorbs everything before this month and every movement not in the
   * buckets, which is exactly why it must be labelled visszaszámolt.
   */
  derivedOpening: number;
  incomeReceived: number;
  /** Mutually exclusive outflow buckets, biggest first. */
  buckets: DashboardMoneyBucket[];
  totalOutflows: number;
  currentBalance: number;
  stillPayable: number;
  reservesTotal: number;
  /** currentBalance − stillPayable − reservesTotal, as on the decision panel. */
  stillSpendable: number;
}

const roundFt = (value: number) => Math.round(value);

function isDebtPayment(
  tx: CashTransaction,
  debtInstallments: CashTransaction[],
): boolean {
  if (typeof tx.id === 'string' && tx.id.startsWith('debt-installment-')) return true;
  // A real expense recorded for the same installment (the virtual row is
  // deduped away in that case): same recognition rule as the dedupe.
  return debtInstallments.some((installment) => {
    const debtName = installment.description.split(' — ')[0]?.trim().toLowerCase();
    return (
      Boolean(debtName) &&
      tx.description.toLowerCase().includes(debtName as string) &&
      ((tx.category || '') === (installment.category || '') ||
        Math.abs(Math.abs(tx.amount) - Math.abs(installment.amount)) <= 1)
    );
  });
}

/**
 * Exact current-month waterfall:
 *   visszaszámolt nyitó + income received − outflow buckets = current balance
 *   current balance − still payable − all reserves = még elkölthető
 *
 * Every paid item lands in exactly one bucket, by source, in this order:
 * savings-goal deposits and paid reserves → "tartalékba/célokra félretéve";
 * envelope (keret) költésnapló spending → "keretekből költve" (never also
 * its category); debt installments / recognised debt payments →
 * "törlesztések"; paid utility bills → "rezsi számlák"; everything else
 * paid → its category (top 5, the rest summed as "egyéb kategóriák" so
 * the identity stays exact). Unpaid items are not outflows here; they are
 * the still-payable line below the current balance.
 */
export function computeDashboardMoneyWaterfall(
  input: DashboardMoneyWaterfallInput,
): DashboardMoneyWaterfall {
  const rates = input.exchangeRates;
  const incomeReceived = roundFt(
    budgetCalculations.calculateTotalIncomeReceived(input.incomes, rates),
  );

  const expenses = budgetCalculations.dedupeDebtInstallmentExpenses(
    input.expenses.filter((tx) => tx.type === 'expense' && !tx.isReserve),
  );
  const debtInstallments = input.debtInstallments ?? [];

  let setAside = input.reserves
    .filter((tx) => hasSettlementDate(tx.paidDate))
    .reduce((sum, tx) => sum + Math.abs(toHuf(tx.amount, tx.currency, rates)), 0);
  let frameSpending = 0;
  let debts = 0;
  const byCategory = new Map<string, number>();

  for (const tx of expenses) {
    if (isSavingsGoalTransaction(tx)) {
      // Net deposits (deposit +, withdrawal −) from the költésnapló.
      setAside += budgetCalculations.ledgerSpentAmount(tx, rates, tx.currency);
    } else if (tx.isBudget) {
      frameSpending += budgetCalculations.ledgerSpentAmount(tx, rates, tx.currency);
    } else if (!hasSettlementDate(tx.paidDate)) {
      // Unpaid: still payable, not money already gone.
      continue;
    } else if (isDebtPayment(tx, debtInstallments)) {
      debts += toHuf(tx.amount, tx.currency, rates);
    } else {
      const category = tx.category?.trim() || 'Egyéb';
      byCategory.set(category, (byCategory.get(category) ?? 0) + toHuf(tx.amount, tx.currency, rates));
    }
  }

  const utilities = input.bills
    .filter((bill) => hasSettlementDate(bill.paidDate))
    .reduce((sum, bill) => sum + input.getBillPaidPortion(bill), 0);

  const categoryBuckets: DashboardMoneyBucket[] = [...byCategory.entries()]
    .map(([label, amount]) => ({ id: `category:${label}`, label, amount: roundFt(amount) }))
    .sort((a, b) => b.amount - a.amount);
  const topCategories = categoryBuckets.slice(0, 5);
  const otherCategories = categoryBuckets.slice(5);
  if (otherCategories.length > 0) {
    topCategories.push({
      id: 'other-categories',
      label: 'Egyéb kategóriák',
      amount: otherCategories.reduce((sum, bucket) => sum + bucket.amount, 0),
    });
  }

  const buckets: DashboardMoneyBucket[] = [
    ...topCategories,
    { id: 'frames', label: 'Keretekből költve', amount: roundFt(frameSpending) },
    {
      id: 'set-aside',
      label: 'Tartalékba és célokra félretéve',
      amount: roundFt(setAside),
    },
    { id: 'utilities', label: 'Rezsi számlák', amount: roundFt(utilities) },
    { id: 'debts', label: 'Törlesztések', amount: roundFt(debts) },
  ]
    .filter((bucket) => bucket.amount !== 0)
    .sort((a, b) => b.amount - a.amount);

  const totalOutflows = buckets.reduce((sum, bucket) => sum + bucket.amount, 0);
  const currentBalance = roundFt(input.currentBalance);
  const stillPayable = roundFt(input.stillPayable);
  const reservesTotal = roundFt(input.reservesTotal);

  return {
    derivedOpening: currentBalance - incomeReceived + totalOutflows,
    incomeReceived,
    buckets,
    totalOutflows,
    currentBalance,
    stillPayable,
    reservesTotal,
    stillSpendable: currentBalance - stillPayable - reservesTotal,
  };
}

export function computeDashboardSnapshot(input: DashboardSnapshotInput) {
  const prefix = monthPrefix(input.selectedYear, input.selectedMonth);
  const utilityBills = input.bills.filter((b) => !utilitiesCalculations.isLegacySettlementBill(b));
  const monthTransactions = input.transactions.filter((t) => t.dueDate.startsWith(prefix));
  const monthExpenses = monthTransactions.filter((t) => t.type === 'expense');
  const monthBills = utilityBills.filter((b) => b.dueDate.startsWith(prefix));
  const monthSettlement = input.settlements.find(
    (s) => s.year === input.selectedYear && s.month === input.selectedMonth,
  );

  const {
    totalBalance,
    lockedSavings,
    totalPending,
    disposableRemaining,
    overdueTotal,
    monthlyBalance,
    incomeReceived,
    spentThisMonth,
  } = input.cashflow;

  const { netBalance: rawRezsiBalance } = utilitiesCalculations.computeNetBalance(
    monthBills,
    input.user?.id,
    input.partnerId,
    input.utilitySplitEnabled,
  );
  const rezsiBalance = monthSettlement ? 0 : rawRezsiBalance;
  const totalBillsThisMonth = monthBills.reduce((s, b) => s + b.total, 0);
  const externalDebts = input.debts.reduce((s, debt) => s + (debt.targetAmount - debt.paidAmount), 0);
  const totalSavings = lockedSavings;
  const totalInvestmentsValue = input.investments
    .filter((i) => i.countInSavings !== false)
    .reduce((sum, inv) => sum + savingsCalculations.computeInvestmentValue(inv).totalValue, 0);
  const businessTotal = input.orders.filter((o) => o.date.startsWith(prefix)).reduce((s, o) => s + o.amount, 0);
  const todayStr = input.todayStr;
  const overdueUnpaidBills = monthBills.filter((b) => isDueOverdue(b, todayStr));

  const debtInstallmentRows = input.debtInstallments ?? [];

  const unpaidItemsList: DashboardUnpaidItem[] = [
    ...(input.canUse('budget')
      ? monthExpenses.filter((t) => !hasSettlementDate(t.paidDate)).map((t) => ({
          id: t.id,
          type: 'expense' as const,
          description: t.description,
          amount: expenseRemaining(t),
          currency: t.currency,
          dueDate: t.dueDate,
          category: t.category,
        }))
      : []),
    ...(input.canUse('budget')
      ? debtInstallmentRows
          .filter((t) => !hasSettlementDate(t.paidDate))
          .map((t) => ({
            id: t.id,
            type: 'expense' as const,
            description: t.description,
            amount: t.amount,
            currency: t.currency,
            dueDate: t.dueDate,
            category: t.category,
          }))
      : []),
    ...(input.canUse('utilities')
      ? monthBills.filter((b) => !b.paidDate).map((b) => ({
          id: b.id as number,
          type: 'bill' as const,
          description: `${b.type} számla`,
          amount: utilitiesCalculations.ourUtilityPortion(b, input.onHouseholdSide, input.utilitySplitEnabled),
          dueDate: b.dueDate,
          category: 'Rezsi',
        }))
      : []),
  ]
    .filter((item) => isUpcomingWithinDays(item.dueDate, todayStr, 3) || toDayjs(item.dueDate).isBefore(toDayjs(todayStr), 'day'))
    .sort((a, b) => compareDates(a.dueDate, b.dueDate));

  const consumptionData: DashboardConsumptionItem[] = input.meters.map((m) => {
    const monthly = metersCalculations.buildMonthlyConsumption(m, input.selectedYear, input.selectedMonth);
    return {
      id: m.id,
      name: m.name,
      location: m.location,
      value: monthly.consumption,
      unit: m.unit,
      isPartial: monthly.isPartial,
      coveredDays: monthly.coveredDays,
      daysInMonth: monthly.daysInMonth,
      isEstimated: monthly.isEstimated,
      isProvisional: monthly.isProvisional,
    };
  });

  const sparklines = buildSparkline(
    input.transactions,
    input.bills,
    input.orders,
    input.onHouseholdSide,
    input.utilitySplitEnabled,
    input.exchangeRates,
  );

  const primaryMetrics: MetricItem[] = [];
  if (input.canUse('budget')) {
    primaryMetrics.push(
      {
        label: 'Aktuális egyenleg',
        value: formatHUF(totalBalance),
        info: HELP.dashboard.balance,
        hint: 'banki szinkron ellenőrzése…',
        icon: Wallet,
        tone: 'primary',
        emphasis: true,
        sparkline: sparklines.income.length > 1 ? sparklines.income : undefined,
      },
      {
        label: 'Fizetendő',
        value: formatHUF(totalPending),
        info: HELP.dashboard.payable,
        hint: unpaidItemsList.length > 0 ? `${unpaidItemsList.length} tétel` : 'Minden rendezve',
        icon: ReceiptText,
        tone: totalPending > 0 ? 'warning' : 'success',
        sparkline: sparklines.spending.length > 1 ? sparklines.spending : undefined,
      },
      {
        label: 'Még elkölthető',
        value: formatHUF(disposableRemaining),
        info: HELP.dashboard.remaining,
        hint: 'egyenleg − fizetendő − tartalék',
        icon: TrendingUp,
        tone: disposableRemaining >= 0 ? 'success' : 'danger',
      },
      {
        label: 'Lejárt',
        value: formatHUF(overdueTotal),
        info: HELP.dashboard.overdue,
        hint: overdueTotal > 0 ? 'Sürgős!' : 'Nincs lejárt',
        icon: AlertCircle,
        tone: overdueTotal > 0 ? 'danger' : 'default',
      },
    );
  }

  const secondaryMetrics: MetricItem[] = [];
  if (input.canUse('savings')) {
    secondaryMetrics.push({
      label: 'Számlák és befektetések',
      value: formatHUF(totalSavings),
      info: HELP.dashboard.wealth,
      hint: 'Beszámító számlák, célok és befektetések',
      icon: PiggyBank,
      tone: 'primary',
      emphasis: true,
    });
  }
  if (input.businessEnabled) {
    secondaryMetrics.push({
      label: input.businessName,
      value: formatHUF(businessTotal),
      info: HELP.dashboard.business,
      hint: 'Tárgyhavi árbevétel',
      icon: TrendingUp,
      tone: 'info',
      sparkline: sparklines.business.length > 1 ? sparklines.business : undefined,
    });
  }
  if (input.canUse('utilities')) {
    secondaryMetrics.push({
      label: input.utilitySplitEnabled ? 'Rezsi mérleg' : 'Havi rezsi',
      value: input.utilitySplitEnabled
        ? `${rezsiBalance >= 0 ? '+' : ''}${formatHUF(rezsiBalance)}`
        : formatHUF(totalBillsThisMonth),
      info: HELP.dashboard.utilities,
      hint: input.utilitySplitEnabled
        ? rezsiBalance > 0
          ? `${input.counterpartyLabel} tartozik`
          : rezsiBalance < 0
            ? 'Te tartozol'
            : 'Rendezve'
        : 'Közüzemi számlák',
      icon: Users,
      tone: input.utilitySplitEnabled
        ? rezsiBalance < 0
          ? 'danger'
          : rezsiBalance > 0
            ? 'success'
            : 'default'
        : 'default',
    });
  }
  if (input.canUse('debts')) {
    secondaryMetrics.push({
      label: 'Tartozások',
      value: formatHUF(externalDebts),
      info: HELP.dashboard.debts,
      hint: 'Hitelek és kölcsönök',
      icon: TrendingDown,
      tone: externalDebts > 0 ? 'warning' : 'success',
    });
  }

  const chartData: DashboardChartPoint[] = Object.entries(
    input.orders.reduce(
      (acc, o) => {
        const k = o.date.substring(0, 7);
        acc[k] = (acc[k] || 0) + o.amount;
        return acc;
      },
      {} as Record<string, number>,
    ),
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([k, v]) => ({ name: k.replace('-', '.'), amount: v }));

  const investmentPayouts: DashboardInvestmentPayout[] = input.investments
    .map((inv) => {
      const payout = savingsCalculations.estimateNextInvestmentPayout(inv);
      if (!payout) return null;
      return { invName: inv.name, owner: inv.owner, ...payout };
    })
    .filter((p): p is DashboardInvestmentPayout => p !== null)
    .sort((a, b) => (!a.date ? 1 : !b.date ? -1 : compareDates(a.date, b.date)));

  const totalUpcomingPayouts = investmentPayouts.reduce((sum, payout) => sum + payout.amount, 0);

  const topSpendingCategories = Object.entries(
    monthExpenses.reduce(
      (acc, tx) => {
        const category = tx.category || 'Egyéb';
        acc[category] = (acc[category] || 0) + tx.amount;
        return acc;
      },
      {} as Record<string, number>,
    ),
  )
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([category, amount]) => ({ category, amount: Math.round(amount) }));

  const savingsGoals = input.savings
    .filter((acc) => acc.type === 'goal')
    .map((goal) => {
      const current = savingsCalculations.computeBalance(goal);
      const target = goal.goalAmount ?? 0;
      return {
        title: goal.institution,
        target_amount: Math.round(target),
        current_amount: Math.round(current),
        remaining_amount: Math.round(Math.max(0, target - current)),
        target_date: goal.targetDate,
      };
    });

  const debtsBreakdown = input.debts
    .map((debt) => ({
      name: debt.name,
      remaining: Math.round(Math.max(0, debt.targetAmount - debt.paidAmount)),
    }))
    .filter((debt) => debt.remaining > 0);

  return {
    monthlyBalance,
    isOverspentThisMonth: monthlyBalance < 0,
    overdueUnpaidBills,
    rezsiBalance,
    primaryMetrics,
    secondaryMetrics,
    dashboardBalance: { manualBalance: totalBalance, disposableRemaining },
    unpaidItemsList,
    exchangeRates: input.exchangeRates,
    monthBills,
    consumptionData,
    investmentPayouts,
    totalUpcomingPayouts,
    totalInvestmentsValue,
    chartData,
    aiCfoContext: {
      year: input.selectedYear,
      month: input.selectedMonth,
      wallet_id: 0,
      total_balance: totalBalance,
      locked_savings: lockedSavings,
      total_pending: totalPending,
      disposable_remaining: disposableRemaining,
      overdue_total: overdueTotal,
      income_received: incomeReceived,
      spent_this_month: spentThisMonth,
      monthly_balance: monthlyBalance,
      total_debts: Math.round(externalDebts),
      top_spending_categories: topSpendingCategories,
      savings_goals: savingsGoals,
      debts: debtsBreakdown,
    },
  };
}

export { formatTodayLong as dashboardTodayFormatted };
