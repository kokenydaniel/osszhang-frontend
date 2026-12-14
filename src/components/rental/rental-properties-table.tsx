'use client';

import { Building2, Home, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, IconPod, ProgressBar, StatusPill, type IconPodTone } from '@/components/design';
import { rentalCalculations } from '@/calculations/rental';
import { formatDate } from '@/utils/dates';
import type { RentalIncomeEntry, RentalProperty } from '@/types/rental';
import type { useConfirmDelete } from '@/hooks/useConfirmDelete';

type Props = {
  properties: RentalProperty[];
  /** Tárgyhavi bevételek a befizetési arányhoz (opcionális). */
  monthEntries?: RentalIncomeEntry[];
  isReader: boolean;
  onEdit: (p: RentalProperty) => void;
  requestDelete: ReturnType<typeof useConfirmDelete>['requestDelete'];
  onDelete: (p: RentalProperty) => void | Promise<void>;
};

const TONES: IconPodTone[] = ['primary', 'info', 'success', 'warning'];

export function RentalPropertiesTable({
  properties,
  monthEntries = [],
  isReader,
  onEdit,
  requestDelete,
  onDelete,
}: Props) {
  if (properties.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        title="Még nincs ingatlan"
        description="Add hozzá az első bérbe adott ingatlant a fenti gombbal."
      />
    );
  }

  return (
    <ul className="divide-y divide-[#E6E3F2]">
      {properties.map((p, index) => {
        const expected = p.monthlyRent + p.monthlyCommonCost;
        const paidThisMonth = monthEntries
          .filter((e) => e.rentalPropertyId === p.id && e.paidDate && e.currency === p.currency)
          .reduce((sum, e) => sum + e.amount, 0);
        return (
          <li key={p.id} className="flex flex-wrap items-start gap-3 py-3.5 first:pt-1 last:pb-0">
            <IconPod icon={index % 2 === 0 ? Building2 : Home} tone={p.isActive ? TONES[index % TONES.length] : 'neutral'} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[15px] font-bold text-[#211D33]">{p.name}</span>
                <StatusPill status={p.isActive ? 'success' : 'neutral'} dot>
                  {p.isActive ? 'Aktív' : 'Inaktív'}
                </StatusPill>
                {p.budgetSyncEnabled ? <StatusPill status="primary">Költségvetésbe szinkronizál</StatusPill> : null}
              </p>
              <p className="mt-0.5 text-[13px] text-[#6E6A82]">
                {[
                  p.address,
                  p.tenantName ? `Bérlő: ${p.tenantName}` : null,
                  p.isActive ? `Esedékesség: minden hónap ${p.dueDay ?? 5}. napja` : null,
                  p.contractEndsAt ? `Szerződés vége: ${formatDate(p.contractEndsAt)}` : null,
                  p.attachmentCount > 0 ? `${p.attachmentCount} csatolmány` : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Nincs további adat'}
              </p>
              {p.isActive && expected > 0 ? (
                <div className="mt-2 w-full max-w-[360px]">
                  <ProgressBar value={paidThisMonth} max={expected} size="md" tone="primary" />
                  <p className="mt-1 text-xs text-[#6E6A82]">
                    Tárgyhó befizetve: {rentalCalculations.formatMoney(paidThisMonth, p.currency)} /{' '}
                    {rentalCalculations.formatMoney(expected, p.currency)}
                  </p>
                </div>
              ) : null}
            </div>
            <div className="shrink-0 whitespace-nowrap text-right">
              <p className="text-[17px] font-extrabold tabular-nums text-[#211D33]">
                {rentalCalculations.formatMoney(p.monthlyRent, p.currency)}
                <span className="text-xs font-semibold text-[#6E6A82]"> / hó</span>
              </p>
              <p className="text-xs text-[#6E6A82]">
                {p.monthlyCommonCost > 0
                  ? `+ közös ktg. ${rentalCalculations.formatMoney(p.monthlyCommonCost, p.currency)}`
                  : 'közös költség nélkül'}
              </p>
            </div>
            {!isReader ? (
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`${p.name} szerkesztése`} onClick={() => onEdit(p)}>
                  <Pencil size={14} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${p.name} törlése`}
                  onClick={() =>
                    requestDelete({
                      title: 'Ingatlan törlése',
                      message: `Biztosan törlöd: „${p.name}"? A hozzá tartozó bevételek is törlődnek.`,
                      onConfirm: () => onDelete(p),
                    })
                  }
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
