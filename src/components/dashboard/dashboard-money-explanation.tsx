'use client';

import classNames from 'classnames';
import { formatHUF } from '@/utils';
import type {
  DashboardBalanceSource,
  DashboardMoneyWaterfall,
} from '@/helpers/dashboard-calculations';
import { DashboardHowItWorks } from './dashboard-collapsible-panel';

/**
 * "Miért ennyi a pénzünk?" — compact, always-open derivation of the
 * current balance: opening + income received − paid out = balance,
 * then what is still payable / set aside and what remains spendable.
 * The full bucket-by-bucket waterfall stays one tap away. The balance
 * itself is not repeated as a hero number here — it lives once in the
 * KPI row above; this panel only shows how it comes out.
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
  const biggest = data?.buckets.filter((bucket) => bucket.amount > 0).slice(0, 3) ?? [];
  return (
    <section
      aria-label="Miért ennyi a pénzünk?"
      className="min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white p-4 sm:p-5"
    >
      <h2 className="text-[17px] font-bold leading-tight text-[#13233B]">
        Miért ennyi a pénzünk?
      </h2>
      <p className="mt-0.5 text-[13px] text-[#5A6B84]">
        {monthLabel} · {balanceSource.hint}
      </p>

      {data ? (
        <>
          <div className="mt-2 divide-y divide-[#D9E2EF]">
            <WhyRow
              label="Hónap eleji egyenleg"
              hint="visszaszámolt nyitó"
              value={formatHUF(data.derivedOpening)}
            />
            <WhyRow
              label="Befolyt bevétel"
              value={`+${formatHUF(data.incomeReceived)}`}
              tone="positive"
            />
            <WhyRow
              label="Kifizetett kiadások"
              hint={
                biggest.length > 0
                  ? `legnagyobb: ${biggest
                      .map(
                        (bucket) =>
                          `${bucket.label.toLowerCase()} ${formatHUF(bucket.amount)}`,
                      )
                      .join(' · ')}`
                  : undefined
              }
              value={`−${formatHUF(data.totalOutflows)}`}
            />
            <WhyRow
              label="Jelenlegi egyenleg"
              value={formatHUF(data.currentBalance)}
              emphasis
            />
          </div>
          <p className="mt-2.5 text-[13px] leading-relaxed text-[#5A6B84]">
            Ebből még fizetendő{' '}
            <b className="whitespace-nowrap tabular-nums text-[#13233B]">
              {formatHUF(data.stillPayable)}
            </b>
            {data.reservesTotal > 0 ? (
              <>
                , tartalékba félretéve{' '}
                <b className="whitespace-nowrap tabular-nums text-[#13233B]">
                  {formatHUF(data.reservesTotal)}
                </b>
              </>
            ) : null}{' '}
            → még elkölthető{' '}
            <b
              className={classNames(
                'whitespace-nowrap tabular-nums',
                data.stillSpendable < 0 ? 'text-[#C62828]' : 'text-[#13233B]',
              )}
            >
              {formatHUF(data.stillSpendable)}
            </b>
            .
          </p>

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
        <p className="mt-3 text-sm leading-relaxed text-[#13233B]">
          Ez a magyarázat csak az aktuális hónapra készül, mert a mostani egyenleghez csak
          az aktuális hónap bevételei és kifizetései köthetők. A kiválasztott hónap
          számai a KPI-sorban láthatók.
        </p>
      )}
    </section>
  );
}

function WhyRow({
  label,
  hint,
  value,
  tone,
  emphasis,
}: {
  label: string;
  hint?: string;
  value: string;
  /** Income is green; a paid expense is neutral, never red. */
  tone?: 'positive';
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <span
        className={classNames(
          'min-w-0 text-[15px] text-[#13233B]',
          emphasis && 'font-bold',
        )}
      >
        {label}
        {hint ? <span className="block text-xs text-[#5A6B84]">{hint}</span> : null}
      </span>
      <span
        className={classNames(
          'shrink-0 whitespace-nowrap tabular-nums',
          emphasis ? 'text-[17px] font-extrabold' : 'text-[15px] font-semibold',
          tone === 'positive' ? 'text-[#177A4C]' : 'text-[#13233B]',
        )}
      >
        {value}
      </span>
    </div>
  );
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
          className="flex flex-row items-center justify-between gap-x-3 py-1.5 sm:items-baseline"
        >
          <span
            className={classNames(
              'min-w-0 flex-1',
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
              'shrink-0 whitespace-nowrap tabular-nums text-foreground sm:text-right',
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
