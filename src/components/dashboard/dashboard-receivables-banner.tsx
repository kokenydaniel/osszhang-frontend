import Link from 'next/link';
import { formatHUF } from '@/utils';
import { AccentPanel } from '@/components/design';
import { ChevronRight, HandCoins } from 'lucide-react';

type Props = {
  totalOutstanding: number;
  openContactCount: number;
};

export function DashboardReceivablesBanner({ totalOutstanding, openContactCount }: Props) {
  if (totalOutstanding <= 0.005) return null;

  const contactHint =
    openContactCount === 1
      ? '1 személynél van hátralék'
      : `${openContactCount} személynél van hátralék`;

  return (
    <AccentPanel
      tone="warning"
      icon={HandCoins}
      title="Kintlévőség"
      description={`${contactHint} — amit még vissza kellene kapnod.`}
      action={
        <Link
          href="/receivables"
          className="text-xs font-bold text-[#5748D6] hover:underline shrink-0 inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 px-2 -my-2"
        >
          Részletek <ChevronRight size={11} />
        </Link>
      }
    >
      <span className="break-words text-[21px] [overflow-wrap:anywhere] font-extrabold tabular-nums text-[#211D33]">{formatHUF(totalOutstanding)}</span>
    </AccentPanel>
  );
}
