'use client';

import { CalendarClock, ChevronDown, CircleCheck, CircleDollarSign, Pencil, Trash2 } from 'lucide-react';
import classNames from 'classnames';
import { useSessionOpenIds } from './rental-disclosure';
import { Button } from '@/components/ui/button';
import { EmptyState, IconPod, StatusBadge } from '@/components/design';
import { rentalCalculations } from '@/calculations/rental';
import { formatDate, sortByEntryDateDesc, today } from '@/utils/dates';
import type { RentalIncomeEntry, RentalProperty } from '@/types/rental';
import type { useConfirmDelete } from '@/hooks/useConfirmDelete';

type Props = {
  entries: RentalIncomeEntry[];
  properties: RentalProperty[];
  isReader: boolean;
  onEdit: (e: RentalIncomeEntry) => void;
  requestDelete: ReturnType<typeof useConfirmDelete>['requestDelete'];
  onDelete: (e: RentalIncomeEntry) => void | Promise<void>;
};

export function RentalIncomeTable({
  entries,
  properties,
  isReader,
  onEdit,
  requestDelete,
  onDelete,
}: Props) {
  const [openIds, toggleOpen] = useSessionOpenIds('income');
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={CircleDollarSign}
        title="Nincs bevétel ebben a hónapban"
        description="Rögzítsd a bérleti díj befizetését — akár részben vagy később is."
      />
    );
  }

  const byDate = sortByEntryDateDesc(entries, (e) => e.dueDate ?? e.paidDate, (e) => e.id);
  // Exceptions first: overdue, then waiting/partial, paid last (date order kept within).
  const sorted = [...byDate].sort((a, b) => {
    const rank = (e: RentalIncomeEntry) =>
      !e.paidDate && e.dueDate && e.dueDate < today() ? 0 : e.paidDate ? 2 : 1;
    return rank(a) - rank(b);
  });

  return (
    <ul className="divide-y divide-[#D9E2EF]">
      {sorted.map((e) => {
        const property = rentalCalculations.propertyById(properties, e.rentalPropertyId);
        const expected = (property?.monthlyRent ?? 0) + (property?.monthlyCommonCost ?? 0);
        const isPartial = !!e.paidDate && expected > 0 && e.amount + 0.005 < expected;
        const isOverdue = !e.paidDate && !!e.dueDate && e.dueDate < today();
        const open = openIds.has(e.id);
        return (
          <li key={e.id} className="py-1 first:pt-0 last:pb-0">
            <button
              type="button"
              onClick={() => toggleOpen(e.id)}
              aria-expanded={open}
              aria-label={`${property?.name ?? 'Bevétel'} részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
              className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left max-sm:min-h-[64px] max-sm:flex-nowrap max-sm:py-2.5"
            >
              <IconPod
                icon={e.paidDate ? CircleCheck : CalendarClock}
                tone={isOverdue ? 'danger' : isPartial ? 'warning' : e.paidDate ? 'success' : 'info'}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-[#13233B]">{property?.name ?? '—'}</span>
                <span className="hidden text-xs tabular-nums text-[#5A6B84] max-sm:block">
                  {e.paidDate
                    ? `befizetve: ${formatDate(e.paidDate)}`
                    : e.dueDate
                      ? `esedékes: ${formatDate(e.dueDate)}`
                      : 'várakozik'}
                </span>
              </span>
              <span className={isOverdue || isPartial ? undefined : 'max-sm:hidden'}>
              {isPartial ? (
                <StatusBadge kind="pending" label={`Részben (${formatDate(e.paidDate!)})`} />
              ) : e.paidDate ? (
                <StatusBadge kind="paid" label={`Befizetve: ${formatDate(e.paidDate)}`} />
              ) : isOverdue ? (
                <StatusBadge kind="overdue" />
              ) : (
                <StatusBadge kind="pending" label="Várakozik" />
              )}
              </span>
              <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#13233B]">
                {rentalCalculations.formatMoney(e.amount, e.currency)}
              </b>
              <ChevronDown size={16} aria-hidden className={classNames('shrink-0 text-[#5A6B84] transition-transform', open && 'rotate-180')} />
            </button>
            {open ? (
              <div className="space-y-2 pb-3 pl-11 pr-1 max-sm:pl-1">
                <p className="break-words text-xs text-[#5A6B84]">
                  {[
                    e.dueDate ? `Esedékes: ${formatDate(e.dueDate)}` : null,
                    e.rentAmount > 0 || e.commonCostAmount > 0
                      ? `bérlet ${rentalCalculations.formatMoney(e.rentAmount, e.currency)} + közös ${rentalCalculations.formatMoney(e.commonCostAmount, e.currency)}`
                      : null,
                    e.note,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Nincs megjegyzés'}
                </p>
                {!isReader ? (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" className="min-h-11" aria-label="Bevétel szerkesztése" onClick={() => onEdit(e)}>
                      <Pencil size={14} /> Szerkesztés
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 text-[#B42332] hover:bg-[#FDEBEC] hover:text-[#B42332]"
                      aria-label="Bevétel törlése"
                      onClick={() =>
                        requestDelete({
                          title: 'Bevétel törlése',
                          message: 'Biztosan törlöd ezt a havi bevétel tételt?',
                          onConfirm: () => onDelete(e),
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
