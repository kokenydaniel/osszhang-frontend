'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { ArrowDownRight, ArrowUpRight, TrendingDown } from 'lucide-react';
import { formatDate, formatHUF } from '@/utils';
import type { LiquidityCalendar as LiquidityCalendarData } from '@/calculations/budget-insights';

/**
 * Plain-language daily balance projection: "how much money will be on the
 * account, day by day?" Bars are tappable; the selected day (lowest by
 * default) shows its income/expense detail below the chart.
 */
export function LiquidityCalendar({
  calendar,
  formatAmount = formatHUF,
  className,
}: {
  calendar: LiquidityCalendarData;
  formatAmount?: (amount: number) => string;
  className?: string;
}) {
  const [selectedDate, setSelectedDate] = useState<string>(calendar.lowestPoint.date);
  const selected =
    calendar.days.find((d) => d.date === selectedDate) ??
    calendar.days.find((d) => d.date === calendar.lowestPoint.date) ??
    calendar.days[0];
  const maxBalance = Math.max(0, ...calendar.days.map((d) => d.projectedBalance));
  const minBalance = Math.min(0, ...calendar.days.map((d) => d.projectedBalance));
  const range = maxBalance - minBalance || 1;
  const eventDays = calendar.days.filter((d) => d.events.some((e) => e.kind !== 'envelope'));
  const selectedEvents = selected?.events.filter((e) => e.kind !== 'envelope') ?? [];
  const selectedEnvelope = selected?.events.filter((e) => e.kind === 'envelope') ?? [];

  const summary = [
    { label: 'Most a számlán', value: calendar.startingBalance },
    { label: `Legkevesebb: ${formatDate(calendar.lowestPoint.date)}`, value: calendar.lowestPoint.balance, highlight: true },
    { label: 'Hónap végén várható', value: calendar.endingBalance },
  ];

  return (
    <div className={className}>
      <div className="grid grid-cols-3 gap-2 max-sm:grid-cols-1">
        {summary.map((s) => (
          <div
            key={s.label}
            className={classNames(
              'rounded-[10px] border p-3.5',
              s.highlight
                ? calendar.goesNegative
                  ? 'border-[#F3B7BE] bg-[#FDEBEC]'
                  : 'border-[#F2DCAE] bg-[#FDF0DC]'
                : 'border-[#D9E2EF] bg-[#F7F9FC]',
            )}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-[#5A6B84]">
              {s.highlight ? <TrendingDown size={14} aria-hidden /> : null}
              {s.label}
            </div>
            <div className={classNames('mt-1 text-[15px] font-extrabold leading-tight tabular-nums', s.value < 0 ? 'text-[#DE3B4B]' : 'text-[#13233B]')}>
              {formatAmount(s.value)}
            </div>
          </div>
        ))}
      </div>

      {calendar.goesNegative ? (
        <p className="mt-2.5 text-[13px] font-semibold text-[#DE3B4B]">
          Figyelem: {formatDate(calendar.lowestPoint.date)} körül mínuszba mehet az egyenleg. Egy fizetést érdemes
          későbbre időzíteni, vagy előbbre hozni egy bevételt.
        </p>
      ) : (
        <p className="mt-2.5 text-[13px] text-[#5A6B84]">
          A vetítés szerint az egyenleg végig pluszban marad, a legkevesebb {formatDate(calendar.lowestPoint.date)} napján lesz.
        </p>
      )}

      {/* Day bars: height = projected end-of-day balance */}
      <div
        className="mt-3 grid h-[104px] items-end gap-[3px] max-sm:h-20"
        style={{ gridTemplateColumns: `repeat(${calendar.days.length}, 1fr)` }}
        role="group"
        aria-label="Napi várható egyenleg, koppints egy napra a részletekért"
      >
        {calendar.days.map((day) => {
          const heightPct = Math.max(6, ((day.projectedBalance - minBalance) / range) * 100);
          const isLowest = day.date === calendar.lowestPoint.date;
          const isSelected = selected?.date === day.date;
          const hasIncome = day.events.some((e) => e.amount > 0 && e.kind !== 'envelope');
          const hasExpense = day.events.some((e) => e.amount < 0 && e.kind !== 'envelope');
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedDate(day.date)}
              aria-pressed={isSelected}
              aria-label={`${formatDate(day.date)}: várható egyenleg ${formatAmount(day.projectedBalance)}${isLowest ? ', ez a hónap mélypontja' : ''}`}
              title={`${formatDate(day.date)} · várható egyenleg ${formatAmount(day.projectedBalance)}`}
              className="flex h-full min-w-0 flex-col items-center justify-end gap-0.5 rounded-t-[3px] focus-visible:outline-2 focus-visible:outline-[#1673C4]"
            >
              <span className="flex h-3.5 items-center text-[10px] leading-none" aria-hidden>
                {hasIncome ? <span className="text-[#1E9E6A]">▲</span> : null}
                {hasExpense ? <span className="text-[#DE3B4B]">▼</span> : null}
              </span>
              <span
                className={classNames(
                  'w-full rounded-t-[3px]',
                  day.projectedBalance < 0
                    ? 'bg-[#DE3B4B]'
                    : isLowest
                      ? 'bg-[#E8890C]'
                      : hasIncome
                        ? 'bg-[#1E9E6A]'
                        : hasExpense
                          ? 'bg-[#F3B7BE]'
                          : 'bg-[#B9D2EC]',
                  isSelected && 'outline outline-2 outline-[#125E9F]',
                )}
                style={{ height: `${heightPct * 0.82}px`, minHeight: 6 }}
              />
            </button>
          );
        })}
      </div>
      <div
        className="grid gap-[3px] text-center text-[10px] text-[#5A6B84]"
        style={{ gridTemplateColumns: `repeat(${calendar.days.length}, 1fr)` }}
        aria-hidden
      >
        {calendar.days.map((d, i) => (
          <span key={d.date} className={d.date === calendar.lowestPoint.date ? 'font-bold text-[#9A5F04]' : undefined}>
            {i % 5 === 0 || i === calendar.days.length - 1 || d.date === calendar.lowestPoint.date
              ? Number(d.date.slice(8, 10))
              : ''}
          </span>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs leading-snug text-[#5A6B84]">
        <span><span className="text-[#1E9E6A]">▲</span> bevétel érkezik</span>
        <span><span className="text-[#DE3B4B]">▼</span> fizetendő van</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-[3px] bg-[#E8890C] align-middle" />mélypont</span>
        <span>Az oszlop magassága = aznapi várható egyenleg</span>
      </div>

      {/* Selected day detail */}
      {selected ? (
        <div className="mt-3 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <b className="text-sm text-[#13233B]">
              {formatDate(selected.date)}
              {selected.date === calendar.lowestPoint.date ? ' · mélypont' : ''}
            </b>
            <span className="text-[13px] text-[#5A6B84]">
              nap végén várható:{' '}
              <b className={classNames('tabular-nums', selected.projectedBalance < 0 ? 'text-[#DE3B4B]' : 'text-[#13233B]')}>
                {formatAmount(selected.projectedBalance)}
              </b>
            </span>
          </div>
          {selectedEvents.length > 0 || selectedEnvelope.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-1">
              {selectedEvents.map((event, i) => (
                <li key={`${event.kind}-${event.id}-${i}`} className="flex items-center justify-between gap-3 py-0.5 text-[13px] leading-snug">
                  <span className="flex min-w-0 items-center gap-1.5 text-[#13233B]">
                    {event.amount > 0 ? (
                      <ArrowUpRight size={14} className="shrink-0 text-[#1E9E6A]" aria-hidden />
                    ) : (
                      <ArrowDownRight size={14} className="shrink-0 text-[#DE3B4B]" aria-hidden />
                    )}
                    <span className="truncate">
                      {event.label}
                      {event.kind === 'reserve' ? ' · tartalék' : event.kind === 'bill' ? ' · rezsi' : ''}
                    </span>
                  </span>
                  <span className={classNames('shrink-0 font-semibold tabular-nums', event.amount > 0 ? 'text-[#1E9E6A]' : 'text-[#13233B]')}>
                    {event.amount > 0 ? '+' : '−'}
                    {formatAmount(Math.abs(event.amount))}
                  </span>
                </li>
              ))}
              {selectedEnvelope.length > 0 ? (
                <li className="flex items-center justify-between gap-3 py-0.5 text-[13px] leading-snug text-[#5A6B84]">
                  <span>Keretekből erre a napra jutó rész</span>
                  <span className="shrink-0 tabular-nums">
                    −{formatAmount(Math.abs(selectedEnvelope.reduce((s, e) => s + e.amount, 0)))}
                  </span>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="mt-1.5 text-[13px] text-[#5A6B84]">Ezen a napon nincs ütemezett bevétel vagy fizetendő.</p>
          )}
        </div>
      ) : null}

      {eventDays.length > 0 ? (
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[13px] font-bold text-[#125E9F]">
            Minden ütemezett mozgás naponként ({eventDays.length} nap)
          </summary>
          <ul className="mt-2 flex flex-col divide-y divide-border">
            {eventDays.map((day) => (
              <li key={day.date} className="py-1 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => setSelectedDate(day.date)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[13px] leading-snug"
                >
                  <span className="font-semibold text-foreground">{formatDate(day.date)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    nap végén{' '}
                    <span className={classNames('font-semibold', day.projectedBalance < 0 ? 'text-rose-600' : 'text-foreground')}>
                      {formatAmount(day.projectedBalance)}
                    </span>
                  </span>
                </button>
                <ul className="mt-1 flex flex-col gap-1">
                  {day.events
                    .filter((e) => e.kind !== 'envelope')
                    .map((event, i) => (
                      <li
                        key={`${event.kind}-${event.id}-${i}`}
                        className="flex items-center justify-between gap-3 py-0.5 text-[13px] leading-snug text-[#5A6B84]"
                      >
                        <span className="min-w-0 truncate">
                          {event.label}
                          {event.kind === 'reserve' ? ' · tartalék' : event.kind === 'bill' ? ' · rezsi' : ''}
                        </span>
                        <span
                          className={classNames(
                            'shrink-0 tabular-nums font-medium',
                            event.amount > 0 ? 'text-emerald-600' : 'text-foreground',
                          )}
                        >
                          {event.amount > 0 ? '+' : '−'}
                          {formatAmount(Math.abs(event.amount))}
                        </span>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="mt-3 text-[13px] leading-relaxed text-[#5A6B84]">
          Nincs további ütemezett bevétel vagy fizetendő tétel ebben az időszakban.
        </p>
      )}
      <p className="mt-3 text-xs leading-relaxed text-[#5A6B84]">
        Így számol: mai egyenleg + várható bevételek − fizetendők, napról napra. A keretek (alkeretek) hátralévő része
        napokra elosztva szerepel, nem egy összegben. A már kifizetett tételek benne vannak a mai egyenlegben, ezért nem
        vonjuk le újra.
      </p>
    </div>
  );
}
