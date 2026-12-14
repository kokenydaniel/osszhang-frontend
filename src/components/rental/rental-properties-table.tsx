'use client';

import { Building2, ChevronDown, Home, Pencil, Trash2 } from 'lucide-react';
import classNames from 'classnames';
import { useSessionOpenIds } from './rental-disclosure';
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
  const [openIds, toggleOpen] = useSessionOpenIds('properties');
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
        const open = openIds.has(p.id);
        return (
          <li key={p.id} className="py-1 first:pt-0 last:pb-0">
            <button
              type="button"
              onClick={() => toggleOpen(p.id)}
              aria-expanded={open}
              aria-label={`${p.name} részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
              className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left"
            >
              <IconPod icon={index % 2 === 0 ? Building2 : Home} tone={p.isActive ? TONES[index % TONES.length] : 'neutral'} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-[#211D33]">{p.name}</span>
              <StatusPill status={p.isActive ? 'success' : 'neutral'} dot>
                {p.isActive ? 'Aktív' : 'Inaktív'}
              </StatusPill>
              <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#211D33]">
                {rentalCalculations.formatMoney(p.monthlyRent, p.currency)}
                <span className="text-xs font-semibold text-[#6E6A82]"> / hó</span>
              </b>
              <ChevronDown size={16} aria-hidden className={classNames('shrink-0 text-[#6E6A82] transition-transform', open && 'rotate-180')} />
            </button>
            {open ? (
              <div className="space-y-2 pb-3 pl-11 pr-1 max-sm:pl-1">
                {p.budgetSyncEnabled ? <StatusPill status="primary">Költségvetésbe szinkronizál</StatusPill> : null}
                <p className="break-words text-[13px] text-[#6E6A82]">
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
                <p className="text-xs text-[#6E6A82]">
                  {p.monthlyCommonCost > 0
                    ? `+ közös ktg. ${rentalCalculations.formatMoney(p.monthlyCommonCost, p.currency)}`
                    : 'közös költség nélkül'}
                </p>
                {p.isActive && expected > 0 ? (
                  <div className="w-full max-w-[360px]">
                    <ProgressBar value={paidThisMonth} max={expected} size="md" tone="primary" />
                    <p className="mt-1 text-xs text-[#6E6A82]">
                      Tárgyhó befizetve: {rentalCalculations.formatMoney(paidThisMonth, p.currency)} /{' '}
                      {rentalCalculations.formatMoney(expected, p.currency)}
                    </p>
                  </div>
                ) : null}
                {!isReader ? (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" className="min-h-11" aria-label={`${p.name} szerkesztése`} onClick={() => onEdit(p)}>
                      <Pencil size={14} /> Szerkesztés
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 text-[#B42332] hover:bg-[#FDEBEC] hover:text-[#B42332]"
                      aria-label={`${p.name} törlése`}
                      onClick={() =>
                        requestDelete({
                          title: 'Ingatlan törlése',
                          message: `Biztosan törlöd: „${p.name}"? A hozzá tartozó bevételek is törlődnek.`,
                          onConfirm: () => onDelete(p),
                        })
                      }
                    >
                      <Trash2 size={14} /> Törlés
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
