'use client';

import classNames from 'classnames';
import { formatDate, formatHUF } from '@/utils';
import type { LiquidityCalendar as LiquidityCalendarData } from '@/calculations/budget-insights';

/**
 * Shared liquidity calendar: projected end-of-day balance bars plus the
 * chronological list of days that actually move money. Data comes from
 * `computeLiquidityCalendar`; dashboard/debts can feed the same shape.
 * Envelope remainders arrive pre-spread per day — those micro-events are
 * summarised in the bar tooltip instead of flooding the event list.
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
  const maxBalance = Math.max(0, ...calendar.days.map((d) => d.projectedBalance));
  const minBalance = Math.min(0, ...calendar.days.map((d) => d.projectedBalance));
  const range = maxBalance - minBalance || 1;
  const eventDays = calendar.days.filter((d) =>
    d.events.some((e) => e.kind !== 'envelope'),
  );

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs">
        <span className="text-muted-foreground">
          Induló egyenleg{' '}
          <span className="font-semibold tabular-nums text-foreground">
            {formatAmount(calendar.startingBalance)}
          </span>
        </span>
        <span className="text-muted-foreground">
          Legalacsonyabb pont{' '}
          <span
            className={classNames(
              'font-semibold tabular-nums',
              calendar.goesNegative ? 'text-rose-600' : 'text-foreground',
            )}
          >
            {formatAmount(calendar.lowestPoint.balance)} · {formatDate(calendar.lowestPoint.date)}
          </span>
        </span>
        <span className="text-muted-foreground">
          Hónap vége{' '}
          <span className="font-semibold tabular-nums text-foreground">
            {formatAmount(calendar.endingBalance)}
          </span>
        </span>
      </div>
      {calendar.goesNegative ? (
        <p className="mt-2 text-xs font-medium text-rose-600">
          A vetítés szerint az egyenleg {formatDate(calendar.lowestPoint.date)} körül mínuszba megy —
          egy fizetést érdemes későbbre időzíteni vagy előbbre hozni egy bevételt.
        </p>
      ) : null}

      <div
        className="mt-4 flex h-24 items-end gap-[2px] overflow-x-auto pb-1"
        role="img"
        aria-label={`Napi vetített egyenleg ${formatDate(calendar.startDate)} és ${formatDate(calendar.endDate)} között, legalacsonyabb pont ${formatAmount(calendar.lowestPoint.balance)}`}
      >
        {calendar.days.map((day) => {
          const heightPct = Math.max(4, ((day.projectedBalance - minBalance) / range) * 100);
          const isLowest = day.date === calendar.lowestPoint.date;
          return (
            <span
              key={day.date}
              title={`${formatDate(day.date)} · vetített egyenleg ${formatAmount(day.projectedBalance)}`}
              className={classNames(
                'min-w-[6px] flex-1 rounded-t-sm',
                day.projectedBalance < 0
                  ? 'bg-rose-500'
                  : isLowest
                    ? 'bg-violet-500'
                    : 'bg-primary/50',
              )}
              style={{ height: `${heightPct}%` }}
            />
          );
        })}
      </div>
      <div className="flex justify-between text-[0.65rem] text-muted-foreground">
        <span>{formatDate(calendar.startDate)}</span>
        <span>{formatDate(calendar.endDate)}</span>
      </div>

      {eventDays.length > 0 ? (
        <ul className="mt-4 flex flex-col divide-y divide-border">
          {eventDays.map((day) => (
            <li key={day.date} className="py-2 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="font-semibold text-foreground">{formatDate(day.date)}</span>
                <span className="tabular-nums text-muted-foreground">
                  vetített egyenleg{' '}
                  <span
                    className={classNames(
                      'font-semibold',
                      day.projectedBalance < 0 ? 'text-rose-600' : 'text-foreground',
                    )}
                  >
                    {formatAmount(day.projectedBalance)}
                  </span>
                </span>
              </div>
              <ul className="mt-1 flex flex-col gap-0.5">
                {day.events
                  .filter((e) => e.kind !== 'envelope')
                  .map((event, i) => (
                    <li
                      key={`${event.kind}-${event.id}-${i}`}
                      className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground"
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
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Nincs további ütemezett bevétel vagy fizetendő tétel ebben az időszakban.
        </p>
      )}
      <p className="mt-3 text-[0.65rem] text-muted-foreground">
        A keretek (alkeretek) hátralévő része napokra elosztva szerepel a vetítésben, nem egy összegben.
      </p>
    </div>
  );
}
