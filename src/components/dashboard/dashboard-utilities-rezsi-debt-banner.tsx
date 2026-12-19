import Link from 'next/link';
import { formatHUF } from '@/utils';
import { AccentPanel } from '@/components/design';
import { ChevronRight, Users } from 'lucide-react';

type Props = {
  rezsiBalance: number;
  counterpartyLabel: string;
};

export function DashboardUtilitiesRezsiDebtBanner({ rezsiBalance, counterpartyLabel }: Props) {
  if (rezsiBalance === 0) return null;

  return (
    <AccentPanel
      tone={rezsiBalance < 0 ? 'warning' : 'success'}
      icon={Users}
      title={rezsiBalance < 0 ? `Rezsi tartozás — ${counterpartyLabel}` : `${counterpartyLabel} tartozik neked`}
      description={`Aktuális rezsi-egyenleg: ${formatHUF(Math.abs(rezsiBalance))}`}
      action={
        <Link
          href="/rezsi-es-kozmuvek?view=bills"
          className="text-xs font-bold text-[#125E9F] hover:underline shrink-0 inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 px-2 -my-2"
        >
          Rezsi <ChevronRight size={11} />
        </Link>
      }
    >
      <span className="break-words text-[21px] [overflow-wrap:anywhere] font-extrabold tabular-nums text-[#13233B]">{formatHUF(Math.abs(rezsiBalance))}</span>
    </AccentPanel>
  );
}
