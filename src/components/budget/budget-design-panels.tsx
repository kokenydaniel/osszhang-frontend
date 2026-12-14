'use client';

import classNames from 'classnames';
import {
  ArrowRight,
  CalendarClock,
  CalendarRange,
  History,
  Lightbulb,
  ListOrdered,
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
      className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4"
    >
      <h2 className="flex items-center gap-2 text-[17px] font-bold text-[#211D33]">Hónap pénzforgalma – tervezett, kifizetett, még várható</h2>
      <p className="mb-3 mt-1 text-[13px] text-[#6E6A82]">A három összeg sosem keveredik, és az irányítópult pontosan ugyanezeket a számokat mutatja.</p>
      <div className="mb-1 mt-3.5 grid grid-cols-1 items-stretch gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        {steps.map((step, i) => (
          <div key={step.label} className="contents">
            {i > 0 ? (
              <ArrowRight size={16} aria-hidden className="shrink-0 rotate-90 self-center justify-self-center font-extrabold text-[#6E6A82] sm:rotate-0" />
            ) : null}
            <div className="min-w-0 rounded-[14px] border border-[#E6E3F2] bg-[#FAF9FF] p-3">
              <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                {step.label}
              </p>
              <p
                className={classNames(
                  'mt-[3px] whitespace-nowrap text-[19px] font-extrabold tabular-nums text-[#211D33]',
                )}
              >
                {formatHUF(step.value)}
              </p>
              <p className="text-[13px] text-[#6E6A82]">{i===0 && totals.income ? `bevétel ${formatHUF(totals.income.planned)}-ból` : i===1 && totals.planned>0 ? `a tervezett ${Math.round((totals.paid/totals.planned)*100)}%-a` : i===2 ? 'még várható kiadás' : ''}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-[#6E6A82]">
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
      title="Következő esedékesek"
      description={undefined}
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
            <li key={item.id} className="flex items-center gap-3 border-b border-[#E6E3F2] py-[11px] last:border-0">
              <span className={item.overdue ? 'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[13px] bg-[#FDEBEC] font-extrabold leading-[1.05] text-[#B42332]' : 'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[13px] bg-[#EFEDFD] font-extrabold leading-[1.05] text-[#5748D6]'}>
                {Number(item.dueDate.slice(8,10))}<small className="text-[10px] font-bold uppercase">{['jan','febr','márc','ápr','máj','jún','júl','aug','szept','okt','nov','dec'][Number(item.dueDate.slice(5,7))-1]}</small>
              </span>
              <span className="min-w-0 flex-1">
                <b className="block break-words text-[15px] leading-snug text-[#211D33]">{item.label}</b>
                <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-[#6E6A82]">
                  {item.overdue ? 'lejárt' : item.dueDate===today ? 'ma esedékes' : formatDate(item.dueDate)} · {item.category}{item.kindLabel ? ` · ${item.kindLabel}` : ''} · push emlékeztető megy
                  {item.overdue ? <StatusBadge kind="overdue" /> : null}
                </span>
              </span>
              <b className="shrink-0 whitespace-nowrap tabular-nums text-[#211D33]">{formatHUF(item.amount)}</b>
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
      description={undefined}
      icon={Scale}
      className="shadow-soft"
      rows={[
        {
          label: 'Fix · hitel, rezsi, biztosítás, előfizetés',
          value: (
            <span className="flex flex-col items-end gap-0.5">
              <span className="whitespace-nowrap tabular-nums">kifizetve {formatHUF(split.fixed.paid)}</span>
              <span className="whitespace-nowrap tabular-nums">még várható {formatHUF(split.fixed.stillExpected)}</span>
            </span>
          ),
        },
        {
          label: 'Változó · kaja, autó, szórakozás – itt lehet spórolni',
          value: (
            <span className="flex flex-col items-end gap-0.5">
              <span className="whitespace-nowrap tabular-nums">kifizetve {formatHUF(split.variable.paid)}</span>
              <span className="whitespace-nowrap tabular-nums">még várható {formatHUF(split.variable.stillExpected)}</span>
            </span>
          ),
        },
      ]}
      footer={`Fix kifizetve / még várható: ${formatHUF(split.fixed.paid)} / ${formatHUF(split.fixed.stillExpected)} · Változó: ${formatHUF(split.variable.paid)} / ${formatHUF(split.variable.stillExpected)}`}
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

export function BudgetLiquidityPanel({ calendar, monthLabel }: { calendar: LiquidityCalendarData; monthLabel?: string }) {
  return (
    <InsightPanel
      title={monthLabel ? `Mikor mennyi pénz lesz a számlán? – ${monthLabel}` : 'Mikor mennyi pénz lesz a számlán?'}
      description="A mai egyenlegből indulunk: minden nap hozzáadjuk a várható bevételt és levonjuk a fizetendőket. Koppints egy napra a részletekért."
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
      description={undefined}
      icon={Repeat}
      className="shadow-soft"
      badge={<span className="rounded-full bg-[#EFEDFD] px-[9px] py-[2px] text-xs font-bold text-[#5748D6]">Évente {formatHUF(summary.yearlyTotal)}</span>}
      footer={`Havonta összesen ${formatHUF(summary.monthlyTotal)} · az éves összeg a havi díj tizenkétszerese.`}
    >
      <ul className="flex flex-col divide-y divide-border">
        {summary.items.map((item) => (
          <li
            key={`${item.id}-${item.name}`}
            className="flex min-w-0 flex-col gap-1 border-b border-[#E6E3F2] py-2.5 text-sm last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
          >
            <span className="min-w-0">
              <span className="block break-words text-[#211D33]">{item.name}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.65rem] text-muted-foreground">
                {item.category}
                {item.dueDate ? ` · ${formatDate(item.dueDate)}` : ''}
                <StatusBadge kind={item.isPaid ? 'paid' : 'pending'} />
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="whitespace-nowrap tabular-nums text-[#211D33]">{formatHUF(item.monthlyAmount)}/hó · <b>{formatHUF(item.yearlyAmount)}/év</b></span>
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


export function BudgetPaymentPriorityDesignPanel({ items }: { items: UpcomingDueItem[] }) {
  const ranked = [...items].sort((a,b)=> Number(b.overdue)-Number(a.overdue) || a.dueDate.localeCompare(b.dueDate));
  return (
    <InsightPanel title="Fizetési prioritás" description="Esedékes tételek rangsora: lejárt és hitel elöl, opcionális hátul." icon={ListOrdered} className="shadow-none">
      {ranked.length===0 ? <p className="text-[13px] text-[#6E6A82]">Nincs fizetendő tétel.</p> : (
        <ul>{ranked.map((item,i)=>(
          <li key={item.id} className="flex items-center justify-between gap-3 border-b border-[#E6E3F2] py-[7px] text-sm last:border-0">
            <span className="min-w-0 break-words">{i+1}. {item.label} {item.overdue ? <StatusBadge kind="overdue" /> : null}</span>
            <b className="shrink-0 whitespace-nowrap tabular-nums">{formatHUF(item.amount)}</b>
          </li>))}</ul>
      )}
    </InsightPanel>
  );
}

export interface BudgetMovementItem { id: string; date: string; label: string; detail: string; amount: number; }
export function BudgetMovementsPanel({ items }: { items: BudgetMovementItem[] }) {
  const months=['jan','febr','márc','ápr','máj','jún','júl','aug','szept','okt','nov','dec'];
  return (
    <InsightPanel title="Részletes költések és mozgások" description="Legújabb elöl, dátum szerint – azonos napon a később rögzített tétel kerül előbbre." icon={History} className="shadow-none">
      {items.length===0 ? <p className="text-[13px] text-[#6E6A82]">Még nincs rögzített mozgás ebben a hónapban.</p> : items.map((item)=>(
        <div key={item.id} className="flex min-w-0 items-start gap-3 border-b border-[#E6E3F2] py-2.5 last:border-0 max-sm:gap-2">
          <span className="w-[52px] shrink-0 rounded-[11px] border border-[#E6E3F2] bg-[#FAF9FF] py-[5px] text-center text-[13px] font-extrabold leading-[1.15]">
            {Number(item.date.slice(8,10))}<small className="block text-[10px] font-bold uppercase text-[#6E6A82]">{months[Number(item.date.slice(5,7))-1]}</small>
          </span>
          <span className="min-w-0 flex-1"><b className="block break-words text-[15px] leading-snug">{item.label}</b><span className="block break-words text-[13px] text-[#6E6A82]">{item.detail}</span></span>
          <b className={item.amount>=0?'shrink-0 whitespace-nowrap tabular-nums text-[#177A4C]':'shrink-0 whitespace-nowrap tabular-nums text-[#DE3B4B]'}>{item.amount>=0?'+':'−'}{formatHUF(Math.abs(item.amount))}</b>
        </div>
      ))}
      <div className="mt-3 rounded-[10px] bg-[#EFEDFD] px-3 py-[9px] text-[13px] font-semibold text-[#5748D6]">Legújabb elöl, dátum szerint – azonos napon a később rögzített tétel kerül előbbre.</div>
    </InsightPanel>
  );
}
