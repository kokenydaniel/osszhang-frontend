'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, CircleHelp } from 'lucide-react';
import { formatHUF } from '@/utils';
import { IconPod, StatusPill } from '@/components/design';
import type { MoneyExplanation } from './budget-money-explanation';

/**
 * Instant "Miért ennyi a pénzünk?" explanation at the top of the budget:
 * plain sentences with the real amounts, biggest first, then the
 * waterfall to the current balance. The full category/frame breakdown
 * and the method note live in the collapsed detail.
 */
export function BudgetMoneyExplanationPanel({
  explanation,
  monthLabel,
  balanceSourceLabel,
}: {
  explanation: MoneyExplanation;
  monthLabel: string;
  balanceSourceLabel: string;
}) {
  const e = explanation;
  // Mobile: one compact row (title + balance); the narrative repeats
  // the hero/balance figures, so it opens on tap. sm+ unchanged.
  const [open, setOpen] = useState(false);
  const biggest = e.lines[0];
  const signed = (amount: number) =>
    `${amount < 0 ? '−' : '+'}${formatHUF(Math.abs(amount))}`;

  return (
    <section
      aria-label="Miért ennyi a pénzünk?"
      className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-3.5"
    >
      <div className="flex min-w-0 flex-row items-center gap-x-3">
        <span className="flex min-w-0 flex-1 items-center gap-3 max-sm:gap-2.5">
          <IconPod icon={CircleHelp} size="sm" />
          <h2 className="min-w-0 flex-1 truncate text-[17px] font-bold leading-tight text-[#211D33] sm:whitespace-normal">
            Miért ennyi a pénzünk?
          </h2>
        </span>
        <span className="flex shrink-0 items-center gap-x-3">
          <span className="max-sm:hidden">
            <StatusPill status={e.stillSpendable >= 0 ? 'success' : 'danger'}>
              még elkölthető {formatHUF(e.stillSpendable)}
            </StatusPill>
          </span>
          <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#211D33] max-sm:text-base">
            {formatHUF(e.currentBalance)}
          </b>
        </span>
      </div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between text-left text-[13px] font-bold text-[#5748D6] sm:hidden"
      >
        {open ? 'Magyarázat becsukása' : 'Miért? A magyarázat megnyitása'}
        <ChevronDown size={16} aria-hidden className={classNames('shrink-0 transition-transform', open && 'rotate-180')} />
      </button>
      <div className={classNames(!open && 'max-sm:hidden')}>

      <p className="mt-2 text-sm leading-relaxed text-[#211D33]">
        Ebben a hónapban ({monthLabel}) eddig{' '}
        <b className="whitespace-nowrap tabular-nums">{formatHUF(e.incomeReceived)}</b> bevétel
        folyt be, és{' '}
        <b className="whitespace-nowrap tabular-nums">{formatHUF(e.totalOut)}</b> ment ki a
        számláról.
        {biggest ? (
          <>
            {' '}
            A legnagyobb tétel: {biggest.label.toLowerCase()}{' '}
            <b className="whitespace-nowrap tabular-nums">{formatHUF(biggest.amount)}</b>.
          </>
        ) : null}{' '}
        Így most <b className="whitespace-nowrap tabular-nums">{formatHUF(e.currentBalance)}</b>{' '}
        van ({balanceSourceLabel}).
      </p>
      <p className="mt-1 text-sm leading-relaxed text-[#211D33]">
        Ebből még fizetendő{' '}
        <b className="whitespace-nowrap tabular-nums">{formatHUF(e.stillPayable)}</b>
        {e.reservesTotal > 0 ? (
          <>
            , tartalékként zárolva{' '}
            <b className="whitespace-nowrap tabular-nums">{formatHUF(e.reservesTotal)}</b>
          </>
        ) : null}
        , ezért még elkölthető{' '}
        <b className="whitespace-nowrap tabular-nums">{formatHUF(e.stillSpendable)}</b>.
      </p>

      <dl className="mt-3 flex flex-col divide-y divide-[#E6E3F2] text-sm">
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="min-w-0 text-[#6E6A82]">Hónap eleji pénz (visszaszámolt)</dt>
          <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#211D33]">
            {formatHUF(e.openingDerived)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="min-w-0 text-[#6E6A82]">Befolyt bevétel</dt>
          <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#177A4C]">
            {signed(e.incomeReceived)}
          </dd>
        </div>
        {e.lines.map((line) => (
          <div key={`${line.kind}-${line.label}`} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="min-w-0 flex-1 break-normal text-[#6E6A82] [overflow-wrap:normal] hyphens-none">{line.label}</dt>
            <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#DE3B4B]">
              {line.amount >= 0 ? `−${formatHUF(line.amount)}` : `+${formatHUF(Math.abs(line.amount))}`}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="min-w-0 font-bold text-[#211D33]">Mostani egyenleg</dt>
          <dd className="shrink-0 whitespace-nowrap font-extrabold tabular-nums text-[#211D33]">
            {formatHUF(e.currentBalance)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="min-w-0 text-[#6E6A82]">Még fizetendő ebben a hónapban</dt>
          <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#211D33]">
            −{formatHUF(e.stillPayable)}
          </dd>
        </div>
        {e.reservesTotal > 0 ? (
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="min-w-0 text-[#6E6A82]">Tartalékként zárolva</dt>
            <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#211D33]">
              −{formatHUF(e.reservesTotal)}
            </dd>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="min-w-0 font-bold text-[#211D33]">Még elkölthető</dt>
          <dd
            className={
              e.stillSpendable >= 0
                ? 'shrink-0 whitespace-nowrap font-extrabold tabular-nums text-[#177A4C]'
                : 'shrink-0 whitespace-nowrap font-extrabold tabular-nums text-[#DE3B4B]'
            }
          >
            {formatHUF(e.stillSpendable)}
          </dd>
        </div>
      </dl>

      <details className="mt-1 text-[13px] text-[#6E6A82]">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold text-[#5748D6]">
          Részletek és hogyan számoljuk?
        </summary>
        <div className="flex flex-col gap-3 pb-1">
          {e.categoryLines.length > 0 ? (
            <div>
              <p className="mb-1 font-bold text-[#211D33]">Kifizetett kiadások kategóriánként</p>
              <ul className="flex flex-col divide-y divide-[#E6E3F2]">
                {e.categoryLines.map((line) => (
                  <li key={line.label} className="flex items-baseline justify-between gap-3 py-1">
                    <span className="min-w-0 flex-1 break-normal [overflow-wrap:normal] hyphens-none">{line.label}</span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">
                      {formatHUF(line.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {e.frameLines.length > 0 ? (
            <div>
              <p className="mb-1 font-bold text-[#211D33]">Keretes költések keretenként</p>
              <ul className="flex flex-col divide-y divide-[#E6E3F2]">
                {e.frameLines.map((line) => (
                  <li key={line.label} className="flex items-baseline justify-between gap-3 py-1">
                    <span className="min-w-0 flex-1 break-normal [overflow-wrap:normal] hyphens-none">{line.label}</span>
                    <span className="shrink-0 whitespace-nowrap tabular-nums">
                      {formatHUF(line.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="leading-relaxed">
            A hónap eleji pénzt nem rögzítjük külön, ezért visszaszámoltuk: mostani egyenleg −
            befolyt bevétel + kifizetett kiadások. Csak a ténylegesen mozgott pénz szerepel
            benne, minden forint egyszer: a rezsi, a tartozás és a biztosítás külön sor, a
            keretes költés a költésnapló alapján, a tartalékból csak a már átvezetett rész (
            {formatHUF(e.reservesPaid)}).
            {e.reservesUnpaid > 0
              ? ` A tartalékból még átvezetendő ${formatHUF(e.reservesUnpaid)}; a teljes tartalék azért vonódik le a még elkölthetőből, mert az a pénz ebben a hónapban zárolva van.`
              : ' A teljes tartalék azért vonódik le a még elkölthetőből, mert az a pénz ebben a hónapban zárolva van.'}{' '}
            Ha valami nincs rögzítve, az a visszaszámolt nyitó összegben jelenik meg eltérésként.
          </p>
        </div>
      </details>
      </div>
    </section>
  );
}
