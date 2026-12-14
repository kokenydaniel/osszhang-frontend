'use client';

import classNames from 'classnames';
import {
  ArrowRight,
  CalendarClock,
  CalendarRange,
  Lightbulb,
  Repeat,
  Scale,
} from 'lucide-react';
import {
  InsightPanel,
  LiquidityCalendar,
  SegmentedBar,
  StatusBadge,
} from '@/components/design';
import { formatDate, formatHUF } from '@/utils';
import type {
  CategoryFrameSuggestion,
  FixedVariableSplit,
  LiquidityCalendar as LiquidityCalendarData,
  PlannedPaidExpected,
  SubscriptionsSummary,
} from '@/calculations/budget-insights';

/** Tervezett → Kifizetve → Még várható strip (expense side + income note). */
export function BudgetPlannedPaidStrip({ totals }: { totals: PlannedPaidExpected }) {
  const steps = [
    { label: 'Tervezett kiadás', value: totals.planned },
    { label: 'Kifizetve', value: totals.paid },
    { label: 'Még fizetendő', value: totals.stillExpected },
  ];
  return (
    <section
      aria-label="Tervezett, kifizetett és még fizetendő kiadás"
      className="rounded-xl border border-border bg-card p-4 shadow-soft"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {steps.map((step, i) => (
          <div key={step.label} className="flex items-center gap-3 sm:flex-1">
            {i > 0 ? (
              <ArrowRight size={16} aria-hidden className="shrink-0 rotate-90 text-primary sm:rotate-0" />
            ) : null}
            <div className="min-w-0">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                {step.label}
              </p>
              <p
                className={classNames(
                  'whitespace-nowrap text-base font-bold tabular-nums sm:text-lg',
                  i === 2 && step.value > 0 ? 'text-amber-600' : 'text-foreground',
                )}
              >
                {formatHUF(step.value)}
              </p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {totals.committedOverPlanned > 0
          ? `A kifizetett és még fizetendő együtt ${formatHUF(totals.committedOverPlanned)} összeggel haladja meg a tervezettet (kerettúllépés). `
          : ''}
        {totals.income
          ? `Bevételből még várható: ${formatHUF(totals.income.stillExpected)} (tervezett ${formatHUF(totals.income.planned)}, befolyt ${formatHUF(totals.income.received)}).`
          : ''}
      </p>
    </section>
  );
}

export interface UpcomingDueItem {
  id: string;
  label: string;
  category: string;
  dueDate: string;
  amount: number;
  overdue: boolean;
  kindLabel?: string;
}

/** Next unpaid items by due date (all of them, chronological — nothing hidden). */
export function BudgetUpcomingDuesPanel({ items, today }: { items: UpcomingDueItem[]; today: string }) {
  const total = items.reduce((s, i) => s + i.amount, 0);
  return (
    <InsightPanel
      title="Következő esedékességek"
      description="Még nem fizetett tételek határidő szerint"
      icon={CalendarClock}
      className="shadow-soft"
      footer={
        items.length > 0
          ? `Összesen még fizetendő a listában: ${formatHUF(total)}`
          : undefined
      }
    >
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nincs függőben lévő fizetendő tétel ebben a hónapban.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-foreground">{item.label}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.65rem] text-muted-foreground">
                  {formatDate(item.dueDate)} · {item.category}
                  {item.kindLabel ? ` · ${item.kindLabel}` : ''}
                  {item.overdue ? <StatusBadge kind="overdue" /> : item.dueDate === today ? (
                    <StatusBadge kind="pending" label="Ma esedékes" />
                  ) : null}
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                {formatHUF(item.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </InsightPanel>
  );
}

function percentLabel(value: number | null): string | undefined {
  return value === null ? undefined : `${String(value).replace('.', ',')}% a bevételből`;
}

export function BudgetFixedVariablePanel({ split }: { split: FixedVariableSplit }) {
  return (
    <InsightPanel
      title="Fix és változó kiadások"
      description="A tervezett kiadás megoszlása"
      icon={Scale}
      className="shadow-soft"
      rows={[
        {
          label: 'Fix · kifizetve / még várható',
          value: `${formatHUF(split.fixed.paid)} / ${formatHUF(split.fixed.stillExpected)}`,
        },
        {
          label: 'Változó · kifizetve / még várható',
          value: `${formatHUF(split.variable.paid)} / ${formatHUF(split.variable.stillExpected)}`,
        },
      ]}
      footer="Fixnek számít a rezsi, lakhatás, hiteltörlesztés, biztosítás és előfizetés jellegű tétel; minden más változó."
    >
      <SegmentedBar
        ariaLabel="Fix és változó kiadások aránya"
        segments={[
          {
            label: 'Fix',
            value: split.fixed.planned,
            valueLabel: formatHUF(split.fixed.planned),
            hint: percentLabel(split.fixed.percentOfIncome),
          },
          {
            label: 'Változó',
            value: split.variable.planned,
            valueLabel: formatHUF(split.variable.planned),
            hint: percentLabel(split.variable.percentOfIncome),
          },
        ]}
      />
    </InsightPanel>
  );
}

export function BudgetLiquidityPanel({ calendar }: { calendar: LiquidityCalendarData }) {
  return (
    <InsightPanel
      title="Likviditási naptár"
      description="Vetített napi egyenleg a még várható tételekkel"
      icon={CalendarRange}
      className="shadow-soft"
    >
      <LiquidityCalendar calendar={calendar} />
    </InsightPanel>
  );
}

export function BudgetSubscriptionsPanel({ summary }: { summary: SubscriptionsSummary }) {
  if (summary.items.length === 0) return null;
  return (
    <InsightPanel
      title="Előfizetések"
      description="Ismétlődő szolgáltatások ebben a hónapban"
      icon={Repeat}
      className="shadow-soft"
      rows={[
        { label: 'Havonta összesen', value: formatHUF(summary.monthlyTotal), emphasis: true },
        { label: 'Évente összesen', value: formatHUF(summary.yearlyTotal) },
      ]}
      footer="Az éves összeg a havi díj tizenkétszerese."
    >
      <ul className="flex flex-col divide-y divide-border">
        {summary.items.map((item) => (
          <li
            key={`${item.id}-${item.name}`}
            className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0"
          >
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-foreground">{item.name}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.65rem] text-muted-foreground">
                {item.category}
                {item.dueDate ? ` · ${formatDate(item.dueDate)}` : ''}
                <StatusBadge kind={item.isPaid ? 'paid' : 'pending'} />
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-xs font-semibold tabular-nums text-foreground">
                {formatHUF(item.monthlyAmount)} / hó
              </span>
              <span className="block text-[0.65rem] tabular-nums text-muted-foreground">
                {formatHUF(item.yearlyAmount)} / év
              </span>
            </span>
          </li>
        ))}
      </ul>
    </InsightPanel>
  );
}

export function BudgetFrameSuggestionsPanel({
  suggestions,
}: {
  suggestions: CategoryFrameSuggestion[];
}) {
  if (suggestions.length === 0) return null;
  return (
    <InsightPanel
      title="Keretjavaslat"
      description="Az elmúlt hónapok tényleges költése alapján"
      icon={Lightbulb}
      className="shadow-soft"
      footer="Csak javaslat — a keret nem változik magától; a tétel szerkesztésével állíthatod át."
    >
      <ul className="flex flex-col divide-y divide-border">
        {suggestions.map((s) => (
          <li key={s.category} className="py-2 text-xs first:pt-0 last:pb-0">
            <span className="font-medium text-foreground">{s.category}</span>
            <span className="text-muted-foreground">
              {' '}
              — az elmúlt {s.monthsConsidered} hónapból {s.overMonths} hónapban túlléptétek a{' '}
              {formatHUF(s.currentFrame)} keretet (átlagos költés {formatHUF(s.averageSpent)}).
              Javasolt keret:{' '}
            </span>
            <span className="font-semibold tabular-nums text-primary">
              {formatHUF(s.suggestedFrame)}
            </span>
            <span className="text-muted-foreground">
              {' '}
              (+{formatHUF(s.increaseAmount)}
              {s.increasePercent !== null
                ? `, ${String(s.increasePercent).replace('.', ',')}%`
                : ''}
              )
            </span>
          </li>
        ))}
      </ul>
    </InsightPanel>
  );
}
