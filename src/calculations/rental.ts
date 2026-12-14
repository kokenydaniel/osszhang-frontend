import type { MetricItem } from '@/components/design';
import { Building2, CalendarClock, CircleDollarSign, Hammer, Wallet } from 'lucide-react';
import { formatCurrency, formatMonthYear } from '@/utils';
import { formatDate } from '@/utils/dates';
import { yearMonthPrefix } from '@/utils/dates';
import { RENTAL_EXPENSE_TYPE_LABELS } from '@/config/rental-expense-types';
import { missingFxCurrencies, toHuf } from '@/utils/money';
import type {
  RentalContractEndReminder,
  RentalExpense,
  RentalIncomeEntry,
  RentalOverdueRent,
  RentalProperty,
  RentalSummary,
} from '@/types/rental';

export type RentalPropertyFormValues = {
  name: string;
  address: string;
  monthlyRent: string;
  monthlyCommonCost: string;
  currency: string;
  tenantName: string;
  dueDay: string;
  notes: string;
  agreementNotes: string;
  contractEndsAt: string;
  isActive: boolean;
  budgetSyncEnabled: boolean;
};

export type RentalIncomeFormValues = {
  rentalPropertyId: string;
  rentAmount: string;
  commonCostAmount: string;
  amount: string;
  currency: string;
  dueDate: string;
  paidDate: string;
  note: string;
};

export type RentalExpenseFormValues = {
  rentalPropertyId: string;
  expenseType: string;
  amount: string;
  currency: string;
  expenseDate: string;
  note: string;
};

function formatMoney(amount: number, currency: string): string {
  return formatCurrency(amount, currency);
}

export type RentalSummaryWithFx = RentalSummary & { missingFxCurrencies: string[] };

export type RentalYieldInsights = {
  /** Befolyt / várható bruttó a tárgyhónapban, 0–100 (%). */
  collectionRate: number;
  /** Nettó (költség után) / várható bruttó, %; lehet negatív. */
  netMargin: number;
  /** Tárgyhavi nettó × 12 — becslés, nem tényleges éves adat. */
  annualisedNet: number;
  /** Tárgyévben befizetett bevételek forintban. */
  yearReceived: number;
  /** Tárgyévi tulajdonosi költségek forintban. */
  yearExpenses: number;
  yearNet: number;
  activeCount: number;
  propertyCount: number;
};

export const rentalCalculations = {
  formatMoney,

  /**
   * Month summary in HUF, converted per property/entry/expense currency
   * (500 EUR rent + 200 000 Ft rent is ~397 500 Ft, not 200 500 Ft).
   * Amounts whose currency has no known rate are excluded and reported
   * in missingFxCurrencies instead of being summed raw.
   */
  buildSummary(params: {
    properties: RentalProperty[];
    incomeEntries: RentalIncomeEntry[];
    expenses: RentalExpense[];
    year: number;
    month: number;
    exchangeRates?: Record<string, number>;
  }): RentalSummaryWithFx {
    const rates = params.exchangeRates ?? { HUF: 1 };
    const active = params.properties.filter((p) => p.isActive);
    const monthEntries = rentalCalculations.entriesForMonth(
      params.incomeEntries,
      params.year,
      params.month,
    );
    const monthPrefix = `${params.year}-${String(params.month).padStart(2, '0')}`;
    const monthExpenses = params.expenses.filter((e) => e.expenseDate.startsWith(monthPrefix));

    const expectedRent = active.reduce(
      (sum, p) => sum + toHuf(p.monthlyRent, p.currency, rates),
      0,
    );
    const expectedCommonCost = active.reduce(
      (sum, p) => sum + toHuf(p.monthlyCommonCost, p.currency, rates),
      0,
    );
    const expectedGross = expectedRent + expectedCommonCost;
    const received = monthEntries
      .filter((e) => e.paidDate)
      .reduce((sum, e) => sum + toHuf(e.amount, e.currency, rates), 0);
    const ownerExpenses = monthExpenses.reduce(
      (sum, e) => sum + toHuf(e.amount, e.currency, rates),
      0,
    );

    return {
      expectedRent: Math.round(expectedRent),
      expectedCommonCost: Math.round(expectedCommonCost),
      expectedGross: Math.round(expectedGross),
      commonCostTotal: Math.round(expectedCommonCost),
      expectedNet: Math.round(expectedGross - ownerExpenses),
      ownerExpenses: Math.round(ownerExpenses),
      received: Math.round(received),
      outstanding: Math.round(expectedGross - received),
      propertyCount: active.length,
      paidCount: monthEntries.filter((e) => e.paidDate).length,
      recordedCount: monthEntries.length,
      unpaidCount: Math.max(0, active.length - monthEntries.filter((e) => e.paidDate).length),
      missingFxCurrencies: missingFxCurrencies(
        [
          ...active.map((p) => p.currency),
          ...monthEntries.map((e) => e.currency),
          ...monthExpenses.map((e) => e.currency),
        ],
        rates,
      ),
    };
  },

  propertyById(properties: RentalProperty[], id: number): RentalProperty | undefined {
    return properties.find((p) => p.id === id);
  },

  entriesForMonth(entries: RentalIncomeEntry[], year: number, month: number): RentalIncomeEntry[] {
    return entries.filter((e) => e.periodYear === year && e.periodMonth === month);
  },

  buildMetricStrip(
    summary: RentalSummary & { missingFxCurrencies?: string[] },
    defaultCurrency: string,
  ): MetricItem[] {
    void defaultCurrency;
    const fmt = (n: number) => formatMoney(n, 'HUF');
    const fxHint =
      summary.missingFxCurrencies && summary.missingFxCurrencies.length > 0
        ? `Árfolyam nélkül kihagyva: ${summary.missingFxCurrencies.join(', ')}`
        : undefined;
    const expectedGross = summary.expectedGross ?? summary.expectedRent + summary.expectedCommonCost;
    return [
      {
        label: 'Várható bérleti díj',
        value: fmt(summary.expectedRent ?? expectedGross),
        hint: fxHint ?? `Bruttó (bérlet + áthárítás): ${fmt(expectedGross)}`,
        icon: CircleDollarSign,
      },
      {
        label: 'Befolyt',
        value: fmt(summary.received),
        hint: `${summary.paidCount} befizetés · ${summary.unpaidCount ?? 0} várakozik`,
        icon: Wallet,
      },
      {
        label: 'Hátralék',
        value: fmt(summary.outstanding),
        hint:
          summary.outstanding > 0
            ? 'Várható − befolyt'
            : summary.outstanding === 0
              ? 'Egyezik a várhatóval'
              : 'Túlfizetés / többlet',
        icon: Building2,
      },
      {
        label: 'Tulajdonosi költség',
        value: fmt(summary.ownerExpenses ?? 0),
        hint: 'Felújítás, karbantartás, közös ktg. (tőled)',
        icon: Hammer,
      },
    ];
  },

  emptyPropertyValues(defaultCurrency: string, budgetSyncDefault: boolean): RentalPropertyFormValues {
    return {
      name: '',
      address: '',
      monthlyRent: '',
      monthlyCommonCost: '0',
      currency: defaultCurrency,
      tenantName: '',
      dueDay: '5',
      notes: '',
      agreementNotes: '',
      contractEndsAt: '',
      isActive: true,
      budgetSyncEnabled: budgetSyncDefault,
    };
  },

  valuesFromProperty(property: RentalProperty): RentalPropertyFormValues {
    return {
      name: property.name,
      address: property.address ?? '',
      monthlyRent: String(property.monthlyRent || ''),
      monthlyCommonCost: String(property.monthlyCommonCost || 0),
      currency: property.currency,
      tenantName: property.tenantName ?? '',
      dueDay: String(property.dueDay ?? 5),
      notes: property.notes ?? '',
      agreementNotes: property.agreementNotes ?? '',
      contractEndsAt: property.contractEndsAt ?? '',
      isActive: property.isActive,
      budgetSyncEnabled: property.budgetSyncEnabled,
    };
  },

  payloadFromProperty(values: RentalPropertyFormValues): Record<string, unknown> {
    return {
      name: values.name.trim(),
      address: values.address.trim() || null,
      monthlyRent: Number(values.monthlyRent) || 0,
      monthlyCommonCost: Number(values.monthlyCommonCost) || 0,
      currency: values.currency,
      tenantName: values.tenantName.trim() || null,
      dueDay: Math.min(28, Math.max(1, Number(values.dueDay) || 5)),
      notes: values.notes.trim() || null,
      agreementNotes: values.agreementNotes.trim() || null,
      contractEndsAt: values.contractEndsAt || null,
      isActive: values.isActive,
      budgetSyncEnabled: values.budgetSyncEnabled,
    };
  },

  dueDateForProperty(property: RentalProperty, year: number, month: number): string {
    const day = Math.min(Math.max(property.dueDay ?? 5, 1), 28);
    return `${yearMonthPrefix(year, month)}-${String(day).padStart(2, '0')}`;
  },

  emptyIncomeValues(
    property: RentalProperty | undefined,
    defaultCurrency: string,
    year: number,
    month: number,
  ): RentalIncomeFormValues {
    const rent = property?.monthlyRent ?? 0;
    const common = property?.monthlyCommonCost ?? 0;
    return {
      rentalPropertyId: property ? String(property.id) : '',
      rentAmount: String(rent),
      commonCostAmount: String(common),
      amount: String(rent + common),
      currency: property?.currency ?? defaultCurrency,
      dueDate: property ? rentalCalculations.dueDateForProperty(property, year, month) : '',
      paidDate: '',
      note: '',
    };
  },

  valuesFromIncome(entry: RentalIncomeEntry): RentalIncomeFormValues {
    return {
      rentalPropertyId: String(entry.rentalPropertyId),
      rentAmount: String(entry.rentAmount ?? entry.amount),
      commonCostAmount: String(entry.commonCostAmount ?? 0),
      amount: String(entry.amount),
      currency: entry.currency,
      dueDate: entry.dueDate ?? '',
      paidDate: entry.paidDate ?? '',
      note: entry.note ?? '',
    };
  },

  payloadFromIncome(
    values: RentalIncomeFormValues,
    year: number,
    month: number,
  ): Record<string, unknown> {
    const rent = Number(values.rentAmount) || 0;
    const common = Number(values.commonCostAmount) || 0;
    const amount = Number(values.amount) || rent + common;
    return {
      rentalPropertyId: Number(values.rentalPropertyId),
      rentAmount: rent,
      commonCostAmount: common,
      amount,
      currency: values.currency,
      periodYear: year,
      periodMonth: month,
      dueDate: values.dueDate || null,
      paidDate: values.paidDate || null,
      note: values.note.trim() || null,
    };
  },

  emptyExpenseValues(property: RentalProperty | undefined, defaultCurrency: string): RentalExpenseFormValues {
    return {
      rentalPropertyId: property ? String(property.id) : '',
      expenseType: 'maintenance',
      amount: '',
      currency: property?.currency ?? defaultCurrency,
      expenseDate: new Date().toISOString().slice(0, 10),
      note: '',
    };
  },

  valuesFromExpense(expense: RentalExpense): RentalExpenseFormValues {
    return {
      rentalPropertyId: String(expense.rentalPropertyId),
      expenseType: expense.expenseType,
      amount: String(expense.amount),
      currency: expense.currency,
      expenseDate: expense.expenseDate,
      note: expense.note ?? '',
    };
  },

  payloadFromExpense(values: RentalExpenseFormValues): Record<string, unknown> {
    return {
      rentalPropertyId: Number(values.rentalPropertyId),
      expenseType: values.expenseType,
      amount: Number(values.amount) || 0,
      currency: values.currency,
      expenseDate: values.expenseDate,
      note: values.note.trim() || null,
    };
  },

  expenseTypeLabel(type: string): string {
    return RENTAL_EXPENSE_TYPE_LABELS[type] ?? type;
  },

  expensesForYear(expenses: RentalExpense[], year: number): RentalExpense[] {
    const prefix = `${year}-`;
    return expenses.filter((e) => e.expenseDate.startsWith(prefix));
  },

  formatOverdueLine(item: RentalOverdueRent): string {
    const tenant = item.tenantName ? ` (${item.tenantName})` : '';
    const sumLabel = item.isPartial ? 'hátralék' : 'esedékes összeg';
    return `${item.name}${tenant}: ${formatMoney(item.amount, item.currency)} ${sumLabel} — határidő ${formatDate(item.dueDate)} (${item.daysOverdue} napja lejárt)`;
  },

  formatContractReminder(item: RentalContractEndReminder): string {
    const date = item.contractEndsAt;
    if (item.overdue) {
      return `${item.name}: szerződés lejárt (${date})`;
    }
    if (item.daysLeft === 0) {
      return `${item.name}: ma jár le a szerződés`;
    }
    return `${item.name}: szerződés ${date}-ig (${item.daysLeft} nap)`;
  },

  periodLabel(month: number, year: number): string {
    return formatMonthYear(month, year);
  },

  /**
   * Hozam/begyűjtés a már kiszámolt havi összesítőből és a tárgyévi
   * tételekből, forintra váltva. Ingatlanérték nincs rögzítve, ezért
   * százalékos hozam (értékre vetítve) nem számolható — csak nettó arány.
   */
  buildYieldInsights(params: {
    summary: RentalSummary;
    properties: RentalProperty[];
    incomeEntries: RentalIncomeEntry[];
    expenses: RentalExpense[];
    year: number;
    exchangeRates?: Record<string, number>;
  }): RentalYieldInsights {
    const rates = params.exchangeRates ?? { HUF: 1 };
    const { summary } = params;
    const yearReceived = params.incomeEntries
      .filter((e) => e.periodYear === params.year && e.paidDate)
      .reduce((sum, e) => sum + toHuf(e.amount, e.currency, rates), 0);
    const yearExpenses = rentalCalculations
      .expensesForYear(params.expenses, params.year)
      .reduce((sum, e) => sum + toHuf(e.amount, e.currency, rates), 0);
    return {
      collectionRate:
        summary.expectedGross > 0
          ? Math.min(100, Math.max(0, (summary.received / summary.expectedGross) * 100))
          : 0,
      netMargin:
        summary.expectedGross > 0 ? (summary.expectedNet / summary.expectedGross) * 100 : 0,
      annualisedNet: Math.round(summary.expectedNet * 12),
      yearReceived: Math.round(yearReceived),
      yearExpenses: Math.round(yearExpenses),
      yearNet: Math.round(yearReceived - yearExpenses),
      activeCount: params.properties.filter((p) => p.isActive).length,
      propertyCount: params.properties.length,
    };
  },
};
