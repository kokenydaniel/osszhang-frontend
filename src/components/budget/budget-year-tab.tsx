'use client';

import { useState } from 'react';
import classNames from 'classnames';
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Bar,
  Legend,
} from 'recharts';
import { BarChart3, ChevronDown, Tag, TrendingDown } from 'lucide-react';
import { formatCompactThousands, formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { SectionPanel, ProgressBar, EmptyState } from '@/components/design';
import {
  BUDGET_YEAR_CHART_COLORS,
  closedPeriodLabel,
  type BudgetYearInsight,
  type BudgetYearSnapshot,
} from '@/calculations/budget-year';
import { BudgetYearInsightsPanel } from './budget-year-insights-panel';
import { BudgetYearAiPanel } from './budget-year-ai-panel';
import {
  BudgetYearDebtsSavingsPanel,
  BudgetYearIncomePanel,
  BudgetYearLedgerPanel,
  BudgetYearMissedIncomePanel,
} from './budget-year-extra-panels';

type BudgetYearTabProps = {
  selectedYear: number;
  previousYear: number;
  snapshot: BudgetYearSnapshot;
  insights: BudgetYearInsight[];
  showDebts: boolean;
  showSavings: boolean;
  categoryColor?: (name: string) => string | undefined;
};

function chartSeriesLabel(dataKey: string | number | undefined): string {
  if (dataKey === 'kiadas') return 'Kiadás';
  if (dataKey === 'bevetel') return 'Bevétel';
  return 'Összeg';
}

function signedHUF(value: number): string {
  if (value > 0) return `+${formatHUF(value)}`;
  if (value < 0) return `−${formatHUF(Math.abs(value))}`;
  return formatHUF(0);
}

/**
 * Annual view, stacked full-width in financial order (approved preview):
 * summary + KPIs, missed income one line, monthly chart, where it went,
 * income sources, debt, savings (details collapsed), ledger breakdown
 * (collapsed), compact insights, AI analysis last. No side-by-side
 * columns, so no empty space next to a shorter panel.
 */
export function BudgetYearTab({
  selectedYear,
  previousYear,
  snapshot,
  insights,
  showDebts,
  showSavings,
  categoryColor,
}: BudgetYearTabProps) {
  const [allCategories, setAllCategories] = useState(false);
  const maxCategory = snapshot.categoryRows.length
    ? Math.max(...snapshot.categoryRows.map((row) => row.value))
    : 0;
  const savingsRate =
    snapshot.totalIncomeYTD > 0
      ? Math.round((snapshot.netYTD / snapshot.totalIncomeYTD) * 1000) / 10
      : null;
  const closedExpense = snapshot.monthlyChart
    .slice(0, snapshot.closedMonths)
    .reduce((sum, m) => sum + m.kiadas, 0);
  const avgMonthlyExpense =
    snapshot.closedMonths > 0 ? Math.round(closedExpense / snapshot.closedMonths) : null;
  const chartData = snapshot.monthlyChart.map((point, index) => ({
    ...point,
    name: snapshot.partialMonth === index + 1 ? `${point.name}*` : point.name,
  }));
  const visibleCategories = allCategories
    ? snapshot.categoryRows
    : snapshot.categoryRows.slice(0, 5);
  const period = closedPeriodLabel(snapshot.closedMonths);

  const kpis = [
    { label: 'Bevétel', value: formatHUF(snapshot.totalIncomeYTD), formula: 'csak befolyt bevétel', tone: 'text-[#0B3D6E]' },
    { label: 'Kiadás', value: formatHUF(snapshot.totalExpenseYTD), formula: 'csak kifizetett tétel', tone: 'text-[#0B3D6E]' },
    {
      label: 'Nettó',
      value: signedHUF(snapshot.netYTD),
      formula: `${formatHUF(snapshot.totalIncomeYTD)} − ${formatHUF(snapshot.totalExpenseYTD)}`,
      tone: snapshot.netYTD >= 0 ? 'text-emerald-700' : 'text-rose-600',
    },
    {
      label: 'Megtakarítási arány',
      value: savingsRate === null ? '—' : `${savingsRate > 0 ? '+' : ''}${savingsRate}%`,
      formula:
        savingsRate === null
          ? 'nettó ÷ bevétel'
          : `nettó ÷ bevétel · ${formatHUF(snapshot.netYTD)} ÷ ${formatHUF(snapshot.totalIncomeYTD)}`,
      tone: 'text-[#0B3D6E]',
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionPanel
        title={snapshot.partialMonth ? `${selectedYear} eddig` : `${selectedYear}`}
        description={
          snapshot.partialMonth
            ? `${period} lezárt időszak · a folyó hónap részleges`
            : 'Teljes év'
        }
        icon={BarChart3}
        tone="primary"
        className="shadow-soft"
        badge={
          snapshot.closedMonths > 0 ? (
            <span className="inline-flex shrink-0 items-center rounded-full bg-[#E3EEF9] px-2.5 py-1 text-xs font-extrabold text-[#0B3D6E]">
              {snapshot.closedMonths} lezárt hónap
            </span>
          ) : undefined
        }
      >
        <p className="text-[15px] leading-relaxed text-[#13233B]">
          {snapshot.netYTD >= 0 ? (
            <>
              Idén eddig <b>{formatHUF(snapshot.netYTD)}-tal több jött be, mint amennyi kiment</b>
            </>
          ) : (
            <>
              Idén eddig <b>{formatHUF(Math.abs(snapshot.netYTD))}-tal több ment ki, mint amennyi bejött</b>
            </>
          )}
          {snapshot.topCategory !== '—' ? (
            <>. A legtöbb pénz a „{snapshot.topCategory}” kategóriába ment</>
          ) : null}
          {showSavings && snapshot.savings ? (
            <>, a megtakarítás nettó <b>{signedHUF(snapshot.savings.netInYear)}</b></>
          ) : null}
          {showDebts && snapshot.debts && snapshot.debts.totalPaidInYear > 0 ? (
            <>, tartozásból <b>{formatHUF(snapshot.debts.totalPaidInYear)}</b> fogyott</>
          ) : null}
          .
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((kpi) => (
            <div key={kpi.label} className="min-w-0 rounded-[12px] border border-[#DCE6F2] bg-[#FBFCFE] p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-muted-foreground">{kpi.label}</p>
              <p className={classNames('mt-1 whitespace-nowrap text-lg font-extrabold tabular-nums max-sm:text-base', kpi.tone)}>
                {kpi.value}
              </p>
              <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{kpi.formula}</p>
            </div>
          ))}
        </div>
      </SectionPanel>

      <BudgetYearMissedIncomePanel snapshot={snapshot} selectedYear={selectedYear} />

      <SectionPanel
        title="Bevétel és kiadás havonta"
        description={`Kék: bevétel · világoskék: kiadás${snapshot.partialMonth ? ' · * folyó hónap részleges' : ''}`}
        icon={BarChart3}
        tone="primary"
        noPadding
        className="shadow-soft"
      >
        <div className="p-4 max-sm:p-3">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(0.92 0.004 250)" />
              <XAxis dataKey="name" interval={0} axisLine={false} tickLine={false} tick={{ fill: 'oklch(0.50 0.012 245)', fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tickFormatter={formatCompactThousands} tick={{ fill: 'oklch(0.50 0.012 245)', fontSize: 11 }} />
              <Tooltip
                cursor={{ fill: 'oklch(0.965 0.005 250)' }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return (
                    <div className="rounded-md border border-border bg-popover px-3 py-2 shadow-md">
                      <p className="mb-1.5 text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">
                        {label} · {selectedYear}
                      </p>
                      {payload.map((entry) => {
                        const dataKey = entry.dataKey as string | undefined;
                        return (
                          <div key={String(dataKey)} className="flex items-center justify-between gap-4 text-xs">
                            <span className="text-foreground/70">{chartSeriesLabel(dataKey)}</span>
                            <span className={classNames('font-semibold tabular-nums', dataKey === 'kiadas' ? 'text-[#5B93C9]' : 'text-[#1673C4]')}>
                              {formatHUF(Number(entry.value ?? 0))}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                }}
              />
              <Legend verticalAlign="top" align="right" wrapperStyle={{ paddingBottom: 12, fontSize: 11 }} />
              <Bar dataKey="bevetel" fill={BUDGET_YEAR_CHART_COLORS.income} name="Bevétel" radius={[3, 3, 0, 0]} />
              <Bar dataKey="kiadas" fill={BUDGET_YEAR_CHART_COLORS.expense} name="Kiadás" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          {avgMonthlyExpense !== null ? (
            <p className="mt-2 text-[13px] leading-snug text-muted-foreground">
              Átlagos havi kiadás lezárt hónapokra: <b className="text-[#13233B]">{formatHUF(avgMonthlyExpense)}</b>{' '}
              ({formatHUF(closedExpense)} ÷ {snapshot.closedMonths} hónap
              {snapshot.partialMonth ? ', a részleges folyó hónap nélkül' : ''}).
            </p>
          ) : null}
        </div>
      </SectionPanel>

      <SectionPanel
        title="Mire ment el?"
        description="Kategóriák kifizetett összeg szerint, legnagyobb elöl · arány a teljes kiadásból"
        icon={Tag}
        tone="info"
        info={HELP.budget.yearCategory}
        className="shadow-soft"
        badge={
          <span className="inline-flex shrink-0 items-center rounded-full bg-[#E3EEF9] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#0B3D6E]">
            {formatHUF(snapshot.totalExpenseYTD)}
          </span>
        }
      >
        {snapshot.categoryRows.length === 0 ? (
          <EmptyState
            icon={TrendingDown}
            title="Még nincs éves adat"
            description="A kifizetett kiadások és rezsi tételek itt jelennek meg kategóriánként."
          />
        ) : (
          <>
            <div className="flex flex-col">
              {visibleCategories.map((row, index) => {
                const color =
                  categoryColor?.(row.name) ??
                  BUDGET_YEAR_CHART_COLORS.bars[index % BUDGET_YEAR_CHART_COLORS.bars.length];
                const share =
                  snapshot.totalExpenseYTD > 0
                    ? Math.round((row.value / snapshot.totalExpenseYTD) * 100)
                    : 0;
                return (
                  <div key={row.name} className="border-b border-[#EDF2F8] py-2.5 last:border-b-0">
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[170px_minmax(0,1fr)_auto_48px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#13233B]">
                        <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: color }} />
                        <span className="min-w-0 break-words">{row.name}</span>
                      </span>
                      <span className="hidden sm:block">
                        <ProgressBar value={row.value} max={maxCategory} size="md" barStyle={{ backgroundColor: color }} />
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-right text-sm font-extrabold tabular-nums text-[#13233B]">
                        {formatHUF(row.value)}
                      </span>
                      <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">{share}%</span>
                    </div>
                    {allCategories ? (
                      <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                        {previousYear} azonos időszak ({period}): {formatHUF(row.previousValue)}
                        {row.delta !== 0 ? (
                          <span className={classNames('ml-1.5 font-semibold', row.delta > 0 ? 'text-rose-600' : 'text-emerald-700')}>
                            ({row.delta > 0 ? '+' : '−'}{formatHUF(Math.abs(row.delta))}
                            {row.deltaPercent !== null ? ` · ${row.deltaPercent > 0 ? '+' : ''}${row.deltaPercent}%` : ''})
                          </span>
                        ) : (
                          <span className="ml-1.5">· változatlan</span>
                        )}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {snapshot.categoryRows.length > 5 ? (
              <button
                type="button"
                aria-expanded={allCategories}
                onClick={() => setAllCategories((v) => !v)}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-[8px] px-2 text-sm font-bold text-[#1673C4] hover:bg-[#E3EEF9]"
              >
                {allCategories ? 'Csak az 5 legnagyobb' : `Összes kategória (${snapshot.categoryRows.length})`}
                <ChevronDown size={15} aria-hidden className={allCategories ? 'rotate-180 transition-transform' : 'transition-transform'} />
              </button>
            ) : null}
          </>
        )}
      </SectionPanel>

      <BudgetYearIncomePanel snapshot={snapshot} selectedYear={selectedYear} />

      <BudgetYearDebtsSavingsPanel
        selectedYear={selectedYear}
        snapshot={snapshot}
        showDebts={showDebts}
        showSavings={showSavings}
      />

      <BudgetYearLedgerPanel snapshot={snapshot} selectedYear={selectedYear} />

      <BudgetYearInsightsPanel insights={insights} />

      <BudgetYearAiPanel selectedYear={selectedYear} snapshot={snapshot} />
    </div>
  );
}
