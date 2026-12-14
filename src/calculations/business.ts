import type { BusinessSettings } from '@/settings/business';
import type { BusinessOrder } from '@/types/business';
import {
  computeAnnualTaxRevenue,
  orderCountsAsTaxRevenue,
  type AnnualTaxRevenueResult,
} from '@/utils/business-tax-revenue';
import { compareDates } from '@/utils';
import { HELP } from '@/config/help';
import type { MetricItem } from '@/components/design';
import {
  CheckCircle,
  ShoppingBag,
} from 'lucide-react';

export interface BusinessFetchOptions {
  silent?: boolean;
}

export type BusinessChartPoint = {
  name: string;
  bevetel: number;
  kintlevoseg: number;
};

export type BusinessChannelPoint = {
  name: string;
  value: number;
};

export type BusinessYearStats = {
  totalYTD: number;
  aov: number;
  topChannel: string;
  channelData: BusinessChannelPoint[];
  chartData: BusinessChartPoint[];
};

export type { AnnualTaxRevenueResult as AnnualRevenueSummary };

export type BusinessOrdersSummary = {
  /** Sum of recorded order amounts. Revenue, not profit: no costs tracked. */
  total: number;
  paidTotal: number;
  pendingTotal: number;
  count: number;
  paidCount: number;
};

export type BusinessVatEstimate = {
  vatPercent: number;
  vatAmount: number;
  grossTotal: number;
};

/** Payment dimension of an order, derived from paidDate + state. */
export type OrderPaymentKind = 'paid' | 'pending' | 'parked';

export type OrderPaymentFilter = 'all' | 'paid' | 'pending';

export interface OrderStatusFilter {
  payment: OrderPaymentFilter;
  /** Workflow status (orderStatus); null = every workflow status. */
  workflow: string | null;
  /** Shown when an order has no orderStatus yet (first configured status). */
  fallbackStatus: string;
}

export interface OrderStatusFilterCounts {
  payment: Record<OrderPaymentFilter, number>;
  /** Configured statuses first (in configured order), then legacy ones. */
  workflow: Array<{ status: string; count: number }>;
}

export const businessCalculations = {
  orderCountsAsTaxRevenue,
  computeAnnualRevenue: computeAnnualTaxRevenue,

  filterByMonth(orders: BusinessOrder[], year: number, month: number): BusinessOrder[] {
    const prefix = `${year}-${month.toString().padStart(2, '0')}`;
    return orders
      .filter((order) => order.date.startsWith(prefix))
      .sort((a, b) => compareDates(b.date, a.date));
  },

  summarizeOrders(orders: BusinessOrder[]): BusinessOrdersSummary {
    const summary: BusinessOrdersSummary = {
      total: 0,
      paidTotal: 0,
      pendingTotal: 0,
      count: orders.length,
      paidCount: 0,
    };
    for (const order of orders) {
      summary.total += order.amount;
      if (order.state === 'RENDBEN') {
        summary.paidTotal += order.amount;
        summary.paidCount += 1;
      } else {
        summary.pendingTotal += order.amount;
      }
    }
    return summary;
  },

  /** Channel sums, largest first, for the channel insight panel. */
  channelBreakdown(orders: BusinessOrder[]): BusinessChannelPoint[] {
    const byChannel = new Map<string, number>();
    for (const order of orders) {
      byChannel.set(order.channel, (byChannel.get(order.channel) ?? 0) + order.amount);
    }
    return [...byChannel.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  },

  /**
   * VAT contained in / added to a tax-revenue total, exactly as the VAT
   * panel has always shown it. Non-VAT regimes (AAM/KATA) estimate 0.
   */
  estimateVat(
    revenueTotal: number,
    settings: Pick<BusinessSettings, 'tax_regime' | 'default_vat_percent' | 'price_input_mode'>,
  ): BusinessVatEstimate {
    const vatPercent = settings.tax_regime === 'vat' ? settings.default_vat_percent : 0;
    const vatAmount =
      settings.price_input_mode === 'net'
        ? Math.round(revenueTotal * vatPercent) / 100
        : Math.round(revenueTotal - revenueTotal / (1 + vatPercent / 100)) || 0;
    const grossTotal =
      settings.price_input_mode === 'net' ? revenueTotal + vatAmount : revenueTotal;
    return { vatPercent, vatAmount, grossTotal };
  },

  computeYearStats(orders: BusinessOrder[], year: number): BusinessYearStats {
    const yearOrders = orders.filter((order) => order.date.startsWith(String(year)));
    const totalYTD = yearOrders.reduce((sum, order) => sum + order.amount, 0);
    const aov = yearOrders.length > 0 ? totalYTD / yearOrders.length : 0;

    const channelData = businessCalculations.channelBreakdown(yearOrders);
    const topChannel = channelData[0]?.name || 'Nincs adat';

    const months = ['Jan', 'Feb', 'Már', 'Ápr', 'Máj', 'Jún', 'Júl', 'Aug', 'Szep', 'Okt', 'Nov', 'Dec'];
    const chartData = months.map((name, index) => {
      const monthStr = (index + 1).toString().padStart(2, '0');
      const prefix = `${year}-${monthStr}`;
      const monthOrders = orders.filter((order) => order.date.startsWith(prefix));
      const bevetel = monthOrders.filter((order) => !!order.paidDate).reduce((sum, order) => sum + order.amount, 0);
      const kintlevoseg = monthOrders.filter((order) => !order.paidDate).reduce((sum, order) => sum + order.amount, 0);
      return { name, bevetel, kintlevoseg };
    });

    return { totalYTD, aov, topChannel, channelData, chartData };
  },

  buildFallbackAdvice(stats: Pick<BusinessYearStats, 'totalYTD' | 'aov' | 'topChannel'>): string {
    let advice = 'A vállalkozásod adatai stabilak. ';
    if (stats.topChannel === 'Meska') {
      advice += 'A Meska kiemelkedően teljesít, érdemes ott egyedi kampányokat indítani. ';
    }
    if (stats.totalYTD > 1_000_000) {
      advice += 'Gratulálunk, átlépted az 1 milliós éves forgalmat! ';
    }
    if (stats.aov < 5000) {
      advice += 'Az átlagos kosárérték növeléséhez érdemes kiegészítő termékeket ajánlani a pénztárnál. ';
    }
    return advice.trim();
  },

  buildStrategyPrompt(
    businessName: string,
    year: number,
    stats: Pick<BusinessYearStats, 'totalYTD' | 'aov' | 'topChannel' | 'channelData'>,
  ): string {
    return `Kérlek, elemezd az alábbi ${businessName} (kisvállalkozás, kézműves webshop) rendelési és bevételi adataimat a(z) ${year}. évre vonatkozóan, és adj egy 3-4 mondatos barátságos, motiváló stratégiát és tanácsot, hogy hogyan tudnám növelni a bevételem.

Adataim:
- Éves forgalom eddig (YTD): ${stats.totalYTD} Ft
- Átlagos rendelési érték (AOV): ${Math.round(stats.aov)} Ft
- Legjobban teljesítő csatorna: ${stats.topChannel}
- Csatornák szerinti bevételek: ${stats.channelData.map((channel) => `${channel.name}: ${channel.value} Ft`).join(', ')}`;
  },

  deriveOrderState(
    paidDate: string | null,
    previousState?: BusinessOrder['state'],
  ): BusinessOrder['state'] {
    if (paidDate) return 'RENDBEN';
    return previousState === 'KINT_PARKOL' ? 'KINT_PARKOL' : 'KINT';
  },

  /** Workflow status label: the stored orderStatus, else the fallback. */
  orderWorkflowStatus(order: Pick<BusinessOrder, 'orderStatus'>, fallbackStatus: string): string {
    return order.orderStatus?.trim() || fallbackStatus;
  },

  /**
   * Paid when a paid date is recorded or the state already says RENDBEN
   * (either signal alone is enough, they can drift on imported rows);
   * KINT_PARKOL stays visibly parked instead of plain pending.
   */
  orderPaymentKind(order: Pick<BusinessOrder, 'paidDate' | 'state'>): OrderPaymentKind {
    if (order.paidDate || order.state === 'RENDBEN') return 'paid';
    if (order.state === 'KINT_PARKOL') return 'parked';
    return 'pending';
  },

  /** Newest order date first; same-day ties break by id descending. */
  sortOrdersNewest(orders: BusinessOrder[]): BusinessOrder[] {
    return [...orders].sort(
      (a, b) => compareDates(b.date, a.date) || b.id - a.id,
    );
  },

  /** Orders matching both status dimensions, newest first. */
  filterOrdersByStatus(orders: BusinessOrder[], filter: OrderStatusFilter): BusinessOrder[] {
    const matches = orders.filter((order) => {
      if (filter.payment !== 'all') {
        const paid = businessCalculations.orderPaymentKind(order) === 'paid';
        if (filter.payment === 'paid' ? !paid : paid) return false;
      }
      if (
        filter.workflow !== null &&
        businessCalculations.orderWorkflowStatus(order, filter.fallbackStatus) !== filter.workflow
      ) {
        return false;
      }
      return true;
    });
    return businessCalculations.sortOrdersNewest(matches);
  },

  /**
   * Chip counts for the status filters. Each dimension counts within
   * the other dimension's current selection, so a chip's number is
   * exactly how many orders picking it would show.
   */
  orderStatusFilterCounts(
    orders: BusinessOrder[],
    configuredStatuses: string[],
    filter: OrderStatusFilter,
  ): OrderStatusFilterCounts {
    const inWorkflow = (order: BusinessOrder) =>
      filter.workflow === null ||
      businessCalculations.orderWorkflowStatus(order, filter.fallbackStatus) === filter.workflow;
    const inPayment = (order: BusinessOrder) => {
      if (filter.payment === 'all') return true;
      const paid = businessCalculations.orderPaymentKind(order) === 'paid';
      return filter.payment === 'paid' ? paid : !paid;
    };

    const payment: Record<OrderPaymentFilter, number> = { all: 0, paid: 0, pending: 0 };
    for (const order of orders) {
      if (!inWorkflow(order)) continue;
      payment.all += 1;
      if (businessCalculations.orderPaymentKind(order) === 'paid') payment.paid += 1;
      else payment.pending += 1;
    }

    const workflowCounts = new Map<string, number>();
    for (const status of configuredStatuses) {
      const label = status.trim();
      if (label && !workflowCounts.has(label)) workflowCounts.set(label, 0);
    }
    for (const order of orders) {
      const label = businessCalculations.orderWorkflowStatus(order, filter.fallbackStatus);
      if (!workflowCounts.has(label)) workflowCounts.set(label, 0);
      if (inPayment(order)) workflowCounts.set(label, (workflowCounts.get(label) ?? 0) + 1);
    }

    return {
      payment,
      workflow: [...workflowCounts.entries()].map(([status, count]) => ({ status, count })),
    };
  },

  /**
   * KPI strip under the monthly hero. Havi forgalom / beérkezett /
   * kintlévőség are the hero value and its stats, so they are not
   * repeated here; konverzió is the only figure shown nowhere else
   * on the monthly tab.
   */
  buildMonthlyMetrics(filteredOrders: BusinessOrder[]): MetricItem[] {
    const paidCount = filteredOrders.filter((order) => order.state === 'RENDBEN').length;
    return [
      {
        label: 'Konverzió',
        value:
          filteredOrders.length > 0
            ? `${Math.round((paidCount / filteredOrders.length) * 100)}%`
            : '—',
        info: HELP.business.conversion,
        hint: `${paidCount}/${filteredOrders.length} fizetve`,
        icon: CheckCircle,
        tone: 'info',
      },
    ];
  },

  /**
   * KPI strip under the yearly hero. AAM/YTD forgalom is the hero
   * value (and the annual tax panel / cashflow chart total), AOV is
   * the hero's "Átlagos rendelés", csatornák száma is a hero stat and
   * "Nincs bizonylat" is in the AAM reconciliation panel, so none of
   * them repeat here; top csatorna is the only remaining figure.
   */
  buildSummaryMetrics(stats: BusinessYearStats): MetricItem[] {
    return [
      {
        label: 'Top csatorna',
        value: stats.topChannel,
        info: HELP.business.topChannel,
        hint: 'Legmagasabb bevétel',
        icon: ShoppingBag,
        tone: 'success',
      },
    ];
  }
};
