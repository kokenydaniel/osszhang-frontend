import Link from 'next/link';
import { formatHUF } from '@/utils';
import { utilitiesCalculations } from '@/calculations/utilities';
import { EmptyState, IconPod, StatusPill, type IconPodTone } from '@/components/design';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { ChevronRight, Droplets, Flame, Phone, ReceiptText, Wifi, Zap, type LucideIcon } from 'lucide-react';
import type { UtilityBill } from '@/types';

type Props = {
  monthBills: UtilityBill[];
  todayStr: string;
  utilitySplitEnabled: boolean;
};

function billIcon(type: string): LucideIcon {
  const name = type.toLowerCase();
  if (name.includes('villany') || name.includes('áram')) return Zap;
  if (name.includes('víz') || name.includes('csatorna')) return Droplets;
  if (name.includes('gáz') || name.includes('fűtés')) return Flame;
  if (name.includes('internet') || name.includes('tv')) return Wifi;
  if (name.includes('telefon') || name.includes('mobil')) return Phone;
  return ReceiptText;
}

export function DashboardUtilitiesSnapshot({ monthBills, todayStr, utilitySplitEnabled }: Props) {
  const items = monthBills
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);

  const total = monthBills.reduce((sum, bill) => sum + bill.total, 0);
  return (
    <DashboardCollapsiblePanel
      id="utilities-snapshot"
      defaultOpen
      collapseOnMobile
      className="h-full"
      title="Aktuális rezsi"
      summary={
        monthBills.length > 0
          ? `${monthBills.length} számla összes ingatlan/szerződés · ${formatHUF(total)}`
          : 'Nincs számla'
      }
      description={`${monthBills.length} számla ebben a hónapban, összes ingatlan és szerződés bontás nélkül összesítve`}
      icon={ReceiptText}
      action={
        <Link href="/rezsi-es-kozmuvek?view=bills" className="-my-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 px-2 text-xs font-bold text-[#125E9F] hover:underline">
          Részletek <ChevronRight size={11} />
        </Link>
      }
    >
      {monthBills.length === 0 ? (
        <EmptyState icon={ReceiptText} title="Nincs rezsi" description="Ebben a hónapban még nincs rögzített számla." />
      ) : (
        <ul className="flex flex-col divide-y divide-[#D9E2EF]">
          {items.map((b) => {
            const settled = !utilitiesCalculations.isBillUnsettled(b, utilitySplitEnabled);
            const overdue = utilitiesCalculations.isBillOverdue(b, { splitEnabled: utilitySplitEnabled, today: todayStr });
            const tone: IconPodTone = settled ? 'success' : overdue ? 'danger' : 'info';
            return (
              <li key={b.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 max-sm:gap-2.5">
                <IconPod icon={billIcon(b.type)} tone={tone} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-[#13233B]">{b.type}</span>
                  <span className="block whitespace-nowrap text-[13px] tabular-nums text-[#5A6B84]">
                    {b.dueDate.replace(/-/g, '.')}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#13233B]">{formatHUF(b.total)}</span>
                  <StatusPill status={settled ? 'success' : overdue ? 'danger' : 'info'} dot>
                    {settled ? 'Kifizetve' : overdue ? 'Lejárt' : 'Függőben'}
                  </StatusPill>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCollapsiblePanel>
  );
}
