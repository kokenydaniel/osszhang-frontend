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
  LiquidityCalendar,
  SegmentedBar,
  StatusBadge,
} from '@/components/design';
import { BudgetCollapsibleSection } from './budget-collapsible-section';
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
    <BudgetCollapsibleSection
      storageKey="planned-paid"
      title="Hónap pénzforgalma"
      totalLabel={formatHUF(totals.stillExpected)}
      statusLabel="még fizetendő"
      statusTone={totals.stillExpected > 0 ? 'warning' : 'success'}
    >
      <p className="mb-3 text-[13px] text-[#6E6A82]">Tervezett, kifizetett és még várható — a három összeg sosem keveredik, és az irányítópult pontosan ugyanezeket a számokat mutatja.</p>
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
    </BudgetCollapsibleSection>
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
  const overdueCount = items.filter((i) => i.overdue).length;
  return (
    <BudgetCollapsibleSection
      storageKey="upcoming-dues"
      title="Következő esedékesek"
      icon={CalendarClock}
      totalLabel={items.length > 0 ? formatHUF(total) : undefined}
      statusLabel={overdueCount > 0 ? `${overdueCount} lejárt` : `${items.length} tétel`}
      statusTone={overdueCount > 0 ? 'danger' : items.length > 0 ? 'warning' : 'success'}
    >
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nincs függőben lévő fizetendő tétel ebben a hónapban.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-y-1.5 border-b border-[#E6E3F2] py-[11px] last:border-0 sm:flex-row sm:items-center sm:gap-x-3 sm:gap-y-0">
              <span className="flex min-w-0 items-center gap-3 sm:flex-1">
                <span className={item.overdue ? 'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[13px] bg-[#FDEBEC] font-extrabold leading-[1.05] text-[#B42332]' : 'flex h-[46px] w-[46px] shrink-0 flex-col items-center justify-center rounded-[13px] bg-[#EFEDFD] font-extrabold leading-[1.05] text-[#5748D6]'}>
                  {Number(item.dueDate.slice(8,10))}<small className="text-[10px] font-bold uppercase">{['jan','febr','márc','ápr','máj','jún','júl','aug','szept','okt','nov','dec'][Number(item.dueDate.slice(5,7))-1]}</small>
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block break-normal text-[15px] leading-snug text-[#211D33] [overflow-wrap:normal] hyphens-none">{item.label}</b>
                  <span className="block break-normal text-[13px] text-[#6E6A82] [overflow-wrap:normal] hyphens-none">
                    {item.overdue ? 'lejárt' : item.dueDate===today ? 'ma esedékes' : formatDate(item.dueDate)} · {item.category}{item.kindLabel ? ` · ${item.kindLabel}` : ''} · push emlékeztető megy
                  </span>
                </span>
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 pl-[58px] sm:contents sm:pl-0">
                {item.overdue ? <StatusBadge kind="overdue" /> : null}
                <b className="ml-auto shrink-0 whitespace-nowrap tabular-nums text-[#211D33] sm:ml-0">{formatHUF(item.amount)}</b>
              </span>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 ? (
        <p className="mt-3 text-[13px] text-[#6E6A82]">Összesen még fizetendő a listában: {formatHUF(total)}</p>
      ) : null}
    </BudgetCollapsibleSection>
  );
}

function percentLabel(value: number | null): string | undefined {
  return value === null ? undefined : `${String(value).replace('.', ',')}% a bevételből`;
}

export function BudgetFixedVariablePanel({ split }: { split: FixedVariableSplit }) {
  const rows = [
    {
      label: 'Fix · hitel, rezsi, biztosítás, előfizetés',
      paid: split.fixed.paid,
      stillExpected: split.fixed.stillExpected,
    },
    {
      label: 'Változó · kaja, autó, szórakozás – itt lehet spórolni',
      paid: split.variable.paid,
      stillExpected: split.variable.stillExpected,
    },
  ];
  return (
    <BudgetCollapsibleSection
      storageKey="fixed-variable"
      title="Fix és változó kiadások"
      icon={Scale}
      totalLabel={formatHUF(split.fixed.planned + split.variable.planned)}
      statusLabel="tervezett"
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
      <dl className="mt-3 flex flex-col divide-y divide-[#E6E3F2]">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-y-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-x-4">
            <dt className="min-w-0 break-normal text-[13px] leading-snug text-[#6E6A82] [overflow-wrap:normal] hyphens-none sm:flex-1">{row.label}</dt>
            <dd className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm font-semibold tabular-nums text-[#211D33] sm:flex-col sm:flex-nowrap sm:items-end">
              <span className="whitespace-nowrap">kifizetve {formatHUF(row.paid)}</span>
              <span className="whitespace-nowrap">még várható {formatHUF(row.stillExpected)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </BudgetCollapsibleSection>
  );
}

export function BudgetLiquidityPanel({ calendar, monthLabel }: { calendar: LiquidityCalendarData; monthLabel?: string }) {
  return (
    <BudgetCollapsibleSection
      storageKey="liquidity"
      title={monthLabel ? `Mikor mennyi pénz lesz a számlán? – ${monthLabel}` : 'Mikor mennyi pénz lesz a számlán?'}
      icon={CalendarRange}
      statusLabel="napi bontás"
    >
      <p className="mb-3 text-[13px] text-[#6E6A82]">A mai egyenlegből indulunk: minden nap hozzáadjuk a várható bevételt és levonjuk a fizetendőket. Koppints egy napra a részletekért.</p>
      <LiquidityCalendar calendar={calendar} />
    </BudgetCollapsibleSection>
  );
}

export function BudgetSubscriptionsPanel({ summary }: { summary: SubscriptionsSummary }) {
  if (summary.items.length === 0) return null;
  return (
    <BudgetCollapsibleSection
      storageKey="subscriptions"
      title="Előfizetések"
      icon={Repeat}
      totalLabel={`${formatHUF(summary.monthlyTotal)}/hó`}
      statusLabel={`${summary.items.length} tétel`}
    >
      <ul className="flex flex-col divide-y divide-border">
        {summary.items.map((item) => (
          <li
            key={`${item.id}-${item.name}`}
            className="flex min-w-0 flex-col gap-1 border-b border-[#E6E3F2] py-2.5 text-sm last:border-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
          >
            <span className="min-w-0 sm:flex-1">
              <span className="block break-normal text-[#211D33] [overflow-wrap:normal] hyphens-none">{item.name}</span>
              <span className="mt-0.5 block break-normal text-[0.65rem] text-muted-foreground [overflow-wrap:normal] hyphens-none">
                {item.category}
                {item.dueDate ? ` · ${formatDate(item.dueDate)}` : ''}
              </span>
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:shrink-0 sm:flex-nowrap">
              <StatusBadge kind={item.isPaid ? 'paid' : 'pending'} />
              <span className="ml-auto whitespace-nowrap tabular-nums text-[#211D33] sm:ml-0">{formatHUF(item.monthlyAmount)}/hó · <b>{formatHUF(item.yearlyAmount)}/év</b></span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-[#6E6A82]">Évente {formatHUF(summary.yearlyTotal)} · az éves összeg a havi díj tizenkétszerese.</p>
    </BudgetCollapsibleSection>
  );
}

export function BudgetFrameSuggestionsPanel({
  suggestions,
}: {
  suggestions: CategoryFrameSuggestion[];
}) {
  if (suggestions.length === 0) return null;
  return (
    <BudgetCollapsibleSection
      storageKey="frame-suggestions"
      title="Keretjavaslat"
      icon={Lightbulb}
      statusLabel={`${suggestions.length} javaslat`}
    >
      <p className="mb-2 text-[13px] text-[#6E6A82]">Az elmúlt hónapok tényleges költése alapján.</p>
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
      <p className="mt-3 text-[13px] text-[#6E6A82]">Csak javaslat — a keret nem változik magától; a tétel szerkesztésével állíthatod át.</p>
    </BudgetCollapsibleSection>
  );
}


export function BudgetPaymentPriorityDesignPanel({ items }: { items: UpcomingDueItem[] }) {
  const ranked = [...items].sort((a,b)=> Number(b.overdue)-Number(a.overdue) || a.dueDate.localeCompare(b.dueDate));
  return (
    <BudgetCollapsibleSection storageKey="payment-priority" title="Fizetési prioritás" icon={ListOrdered} totalLabel={ranked.length > 0 ? formatHUF(ranked.reduce((sum, i) => sum + i.amount, 0)) : undefined} statusLabel={`${ranked.length} tétel`} statusTone={ranked.some((i) => i.overdue) ? 'danger' : 'primary'}>
      <p className="mb-2 text-[13px] text-[#6E6A82]">Esedékes tételek rangsora: lejárt és hitel elöl, opcionális hátul.</p>
      {ranked.length===0 ? <p className="text-[13px] text-[#6E6A82]">Nincs fizetendő tétel.</p> : (
        <ul>{ranked.map((item,i)=>(
          <li key={item.id} className="flex flex-col gap-y-1 border-b border-[#E6E3F2] py-[7px] text-sm last:border-0 sm:flex-row sm:items-center sm:gap-x-3">
            <span className="min-w-0 break-normal [overflow-wrap:normal] hyphens-none sm:flex-1">{i+1}. {item.label}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:contents">
              {item.overdue ? <StatusBadge kind="overdue" /> : null}
              <b className="ml-auto shrink-0 whitespace-nowrap tabular-nums sm:ml-0">{formatHUF(item.amount)}</b>
            </span>
          </li>))}</ul>
      )}
    </BudgetCollapsibleSection>
  );
}

export interface BudgetMovementItem { id: string; date: string; label: string; detail: string; amount: number; }
export function BudgetMovementsPanel({ items }: { items: BudgetMovementItem[] }) {
  const months=['jan','febr','márc','ápr','máj','jún','júl','aug','szept','okt','nov','dec'];
  return (
    <BudgetCollapsibleSection storageKey="movements" title="Részletes költések és mozgások" icon={History} statusLabel={`${items.length} mozgás`}>
      <p className="mb-2 text-[13px] text-[#6E6A82]">Legújabb elöl, dátum szerint – azonos napon a később rögzített tétel kerül előbbre.</p>
      {items.length===0 ? <p className="text-[13px] text-[#6E6A82]">Még nincs rögzített mozgás ebben a hónapban.</p> : items.map((item)=>(
        <div key={item.id} className="flex min-w-0 flex-col gap-y-1 border-b border-[#E6E3F2] py-2.5 last:border-0 sm:flex-row sm:items-start sm:gap-x-3">
          <span className="flex min-w-0 items-start gap-3 max-sm:gap-2 sm:flex-1">
            <span className="w-[52px] shrink-0 rounded-[11px] border border-[#E6E3F2] bg-[#FAF9FF] py-[5px] text-center text-[13px] font-extrabold leading-[1.15]">
              {Number(item.date.slice(8,10))}<small className="block text-[10px] font-bold uppercase text-[#6E6A82]">{months[Number(item.date.slice(5,7))-1]}</small>
            </span>
            <span className="min-w-0 flex-1"><b className="block break-normal text-[15px] leading-snug [overflow-wrap:normal] hyphens-none">{item.label}</b><span className="block break-normal text-[13px] text-[#6E6A82] [overflow-wrap:normal] hyphens-none">{item.detail}</span></span>
          </span>
          <b className={item.amount>=0?'shrink-0 whitespace-nowrap tabular-nums text-[#177A4C] max-sm:self-end':'shrink-0 whitespace-nowrap tabular-nums text-[#DE3B4B] max-sm:self-end'}>{item.amount>=0?'+':'−'}{formatHUF(Math.abs(item.amount))}</b>
        </div>
      ))}
    </BudgetCollapsibleSection>
  );
}
