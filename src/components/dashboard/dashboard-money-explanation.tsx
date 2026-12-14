'use client';

import classNames from 'classnames';
import { Info } from 'lucide-react';
import { IconPod } from '@/components/design';
import { formatHUF } from '@/utils';
import type {
  DashboardBalanceSource,
  DashboardMoneyWaterfall,
} from '@/helpers/dashboard-calculations';
import { DashboardHowItWorks } from './dashboard-collapsible-panel';

/**
 * "Miért ennyi a pénzünk?" — instant plain-language explanation of the
 * current balance, biggest reasons first, with the exact waterfall
 * behind a tap. Exported for reuse (e.g. on the budget page): feed it
 * `computeDashboardMoneyWaterfall(...)` from
 * `@/helpers/dashboard-calculations` plus the live balance source.
 * Pass `data: null` for a non-current month: a past month cannot be
 * tied to today's balance, so the panel says so instead of faking it.
 */
export function DashboardMoneyExplanationPanel({
  data,
  monthLabel,
  balanceSource,
}: {
  data: DashboardMoneyWaterfall | null;
  monthLabel: string;
  balanceSource: DashboardBalanceSource;
}) {
  return (
    <section
      aria-label="Miért ennyi a pénzünk?"
      className="min-w-0 rounded-[10px] border border-[#E6E3F2] bg-white p-4 sm:p-[22px]"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-x-4">
        <div className="flex min-w-0 items-center gap-3">
          <IconPod icon={Info} tone="primary" size="sm" />
          <div className="min-w-0">
            <h2 className="break-normal text-[17px] font-bold leading-tight text-[#211D33] [overflow-wrap:normal] hyphens-none">
              Miért ennyi a pénzünk?
            </h2>
            <p className="mt-0.5 break-normal text-[13px] text-[#6E6A82] [overflow-wrap:normal] hyphens-none">
              {monthLabel} · {balanceSource.hint}
            </p>
          </div>
        </div>
        {data ? (
          <p className="whitespace-nowrap pl-[46px] text-[26px] font-extrabold leading-tight tabular-nums text-[#211D33] sm:pl-0 sm:text-right">
            {formatHUF(data.currentBalance)}
          </p>
        ) : null}
      </div>

      {data ? (
        <>
          <div className="mt-3 flex flex-col gap-1.5 text-sm leading-relaxed text-[#211D33]">
            <p>
              Most <strong>{formatHUF(data.currentBalance)}</strong> az egyenlegünk.{' '}
              {data.incomeReceived > 0 ? (
                <>
                  Ebben a hónapban eddig <strong>{formatHUF(data.incomeReceived)}</strong>{' '}
                  bevétel érkezett be.
                </>
              ) : (
                <>Ebben a hónapban még nem érkezett be rögzített bevétel.</>
              )}
            </p>
            <BiggestReasons data={data} />
            <p>{closingSentence(data)}</p>
          </div>

          <div className="mt-3">
            <DashboardHowItWorks
              id="money-waterfall-how"
              summary="Hogyan jön ki? A hónap lépésről lépésre"
            >
              <WaterfallRows data={data} />
              <p>
                A nyitó nem rögzített nyitóegyenleg, hanem{' '}
                <strong>visszaszámolt nyitó</strong>: mostani egyenleg − befolyt bevétel +
                kifizetések. Minden korábbi pénz és minden itt nem szereplő mozgás ebben az
                egy számban van, ezért a lépések pontosan a mostani egyenlegre jönnek ki.
              </p>
              <p>
                Minden kifizetés csak egy sorban szerepel: a célokra és tartalékba félretett
                pénz külön sor, a keretekből költött összeg a költésnaplóból jön (nem
                számolódik bele újra a kategóriájába), a törlesztés és a rezsi számla külön
                sor, a többi kifizetés a kategóriája szerint, a legnagyobb öt kategória
                külön, a többi egyben. A még ki nem fizetett tételek nem a kifizetések
                között vannak, hanem a „még fizetendő” sorban.
              </p>
              <p>
                A még elkölthetőből a hónap összes tartaléka levonódik, a már félretett és a
                még félreteendő is, hogy a félretett pénz ne legyen kétszer elkölthető.
              </p>
              <p>{balanceSource.explanation}</p>
            </DashboardHowItWorks>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm leading-relaxed text-[#211D33]">
          Ez a magyarázat csak az aktuális hónapra készül, mert a mostani egyenleghez csak
          az aktuális hónap bevételei és kifizetései köthetők. A kiválasztott hónap
          számai lent láthatók.
        </p>
      )}
    </section>
  );
}

function BiggestReasons({ data }: { data: DashboardMoneyWaterfall }) {
  const reasons = data.buckets.filter((bucket) => bucket.amount > 0).slice(0, 3);
  if (reasons.length === 0) {
    return <p>Rögzített kifizetés még nincs ebben a hónapban.</p>;
  }
  const [first, ...rest] = reasons;
  return (
    <p>
      A legtöbb pénz erre ment el: <strong>{first.label}</strong> {formatHUF(first.amount)}
      {rest.map((bucket) => (
        <span key={bucket.id}>
          {'; utána '}
          <strong>{bucket.label}</strong> {formatHUF(bucket.amount)}
        </span>
      ))}
      .
    </p>
  );
}

function closingSentence(data: DashboardMoneyWaterfall): string {
  const reserves =
    data.reservesTotal > 0
      ? ` és ${formatHUF(data.reservesTotal)} tartalékba van félretéve`
      : '';
  if (data.stillSpendable >= 0) {
    return `Még ${formatHUF(data.stillPayable)} fizetendő van hátra${reserves}, így még ${formatHUF(data.stillSpendable)} költhető el.`;
  }
  return `Még ${formatHUF(data.stillPayable)} fizetendő van hátra${reserves}, ezért a még elkölthető ${formatHUF(data.stillSpendable)}: ${formatHUF(-data.stillSpendable)}-tal több a hátra lévő kötelezettség, mint az egyenleg.`;
}

function WaterfallRows({ data }: { data: DashboardMoneyWaterfall }) {
  let running = data.derivedOpening;
  const rows: {
    label: string;
    amount: string;
    running: number;
    emphasis?: boolean;
  }[] = [
    {
      label: 'Visszaszámolt nyitó (nem rögzített nyitóegyenleg)',
      amount: formatHUF(data.derivedOpening),
      running,
    },
  ];
  running += data.incomeReceived;
  rows.push({
    label: 'Befolyt bevétel',
    amount: `+${formatHUF(data.incomeReceived)}`,
    running,
  });
  for (const bucket of data.buckets) {
    running -= bucket.amount;
    rows.push({
      label: bucket.label,
      amount:
        bucket.amount >= 0
          ? `−${formatHUF(bucket.amount)}`
          : `+${formatHUF(-bucket.amount)}`,
      running,
    });
  }
  rows.push({
    label: 'Mostani egyenleg',
    amount: formatHUF(data.currentBalance),
    running: data.currentBalance,
    emphasis: true,
  });
  rows.push({
    label: 'Még fizetendő',
    amount: `−${formatHUF(data.stillPayable)}`,
    running: data.currentBalance - data.stillPayable,
  });
  rows.push({
    label: 'Tartalék összesen (fizetett és fizetetlen is)',
    amount: `−${formatHUF(data.reservesTotal)}`,
    running: data.stillSpendable,
  });
  rows.push({
    label: 'Még elkölthető',
    amount: formatHUF(data.stillSpendable),
    running: data.stillSpendable,
    emphasis: true,
  });

  return (
    <div className="divide-y divide-border">
      {rows.map((row, index) => (
        <div
          key={`${row.label}-${index}`}
          className="flex flex-col gap-y-0.5 py-1.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-3"
        >
          <span
            className={classNames(
              'min-w-0 flex-1 break-normal [overflow-wrap:normal] hyphens-none',
              row.emphasis ? 'font-bold text-foreground' : 'text-muted-foreground',
            )}
          >
            {row.label}
            <span className="block text-xs tabular-nums">
              egyenleg utána: {formatHUF(row.running)}
            </span>
          </span>
          <span
            className={classNames(
              'shrink-0 whitespace-nowrap tabular-nums text-foreground max-sm:self-start sm:text-right',
              row.emphasis ? 'text-base font-extrabold' : 'text-sm font-semibold',
            )}
          >
            {row.amount}
          </span>
        </div>
      ))}
    </div>
  );
}
