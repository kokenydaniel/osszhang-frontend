'use client';

import Link from 'next/link';
import { formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { AccentPanel } from '@/components/design';
import { ChevronRight, CircleDollarSign } from 'lucide-react';
import type { DashboardExpectedInflowsSummary } from '@/helpers/dashboard-expected-inflows';
import classNames from 'classnames';

type Props = {
  summary: DashboardExpectedInflowsSummary;
};

function formatSignedHuf(amount: number): string {
  const abs = formatHUF(Math.abs(amount));
  if (amount > 0) return `+${abs}`;
  if (amount < 0) return `−${abs}`;
  return abs;
}

export function DashboardExpectedInflowsSummary({ summary }: Props) {
  const { lines, netExpected, incomingTotal, owedTotal } = summary;
  const tone = netExpected > 0 ? 'success' : netExpected < 0 ? 'warning' : 'info';

  const netDescription =
    owedTotal > 0 && incomingTotal > 0
      ? `${formatHUF(incomingTotal)} várható bevétel, ${formatHUF(owedTotal)} rezsi tartozás levonva.`
      : owedTotal > 0
        ? 'A rezsi tartozás miatt nettóban kötelezettség látszik.'
        : 'Elmaradt bevételek, kintlévőség és rezsi egyenleg együtt.';

  return (
    <AccentPanel
      tone={tone}
      icon={CircleDollarSign}
      title="Várható pénz — összesítés"
      description={netDescription}
      titleInfo={HELP.dashboard.expectedInflows}
      className="col-span-full"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
            Nettó (kerekítve)
          </p>
          <p
            className={classNames(
              'break-words text-[21px] [overflow-wrap:anywhere] font-extrabold tabular-nums',
              netExpected > 0 && 'text-[#177A4C]',
              netExpected < 0 && 'text-[#9A5F04]',
              netExpected === 0 && 'text-[#211D33]',
            )}
          >
            {formatHUF(netExpected)}
          </p>
        </div>

        <ul className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:justify-end sm:max-w-[70%]">
          {lines.map((line) => (
            <li key={line.id}>
              <Link
                href={line.href}
                className={classNames(
                  'flex min-h-11 flex-col justify-center gap-0.5 rounded-[10px] border bg-white px-3 py-2 text-left transition-colors hover:bg-[#FAF9FF]',
                  line.amount > 0
                    ? 'border-[#BFE6D2]'
                    : 'border-[#F2DCAE]',
                )}
              >
                <span className="text-xs font-bold leading-tight text-[#6E6A82]">
                  {line.label}
                </span>
                <span
                  className={classNames(
                    'inline-flex flex-wrap items-center gap-1 break-words [overflow-wrap:anywhere] text-sm font-bold tabular-nums',
                    line.amount > 0 ? 'text-[#177A4C]' : 'text-[#9A5F04]',
                  )}
                >
                  {formatSignedHuf(line.amount)}
                  <ChevronRight size={12} className="opacity-60 shrink-0" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </AccentPanel>
  );
}
