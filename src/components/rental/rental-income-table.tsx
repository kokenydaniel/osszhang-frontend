'use client';

import { CalendarClock, CircleCheck, CircleDollarSign, Pencil, Trash2 } from 'lucide-react';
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
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={CircleDollarSign}
        title="Nincs bevétel ebben a hónapban"
        description="Rögzítsd a bérleti díj befizetését — akár részben vagy később is."
      />
    );
  }

  const sorted = sortByEntryDateDesc(entries, (e) => e.dueDate ?? e.paidDate, (e) => e.id);

  return (
    <ul className="divide-y divide-[#E6E3F2]">
      {sorted.map((e) => {
        const property = rentalCalculations.propertyById(properties, e.rentalPropertyId);
        const expected = (property?.monthlyRent ?? 0) + (property?.monthlyCommonCost ?? 0);
        const isPartial = !!e.paidDate && expected > 0 && e.amount + 0.005 < expected;
        const isOverdue = !e.paidDate && !!e.dueDate && e.dueDate < today();
        return (
          <li key={e.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-1 last:pb-0">
            <IconPod
              icon={e.paidDate ? CircleCheck : CalendarClock}
              tone={isOverdue ? 'danger' : isPartial ? 'warning' : e.paidDate ? 'success' : 'info'}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#211D33]">{property?.name ?? '—'}</p>
              <p className="text-xs text-[#6E6A82]">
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
            </div>
            {isPartial ? (
              <StatusBadge kind="pending" label={`Részben (${formatDate(e.paidDate!)})`} />
            ) : e.paidDate ? (
              <StatusBadge kind="paid" label={`Befizetve: ${formatDate(e.paidDate)}`} />
            ) : isOverdue ? (
              <StatusBadge kind="overdue" />
            ) : (
              <StatusBadge kind="pending" label="Várakozik" />
            )}
            <span className="shrink-0 whitespace-nowrap text-[15px] font-extrabold tabular-nums text-[#211D33]">
              {rentalCalculations.formatMoney(e.amount, e.currency)}
            </span>
            {!isReader ? (
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Bevétel szerkesztése" onClick={() => onEdit(e)}>
                  <Pencil size={14} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Bevétel törlése"
                  onClick={() =>
                    requestDelete({
                      title: 'Bevétel törlése',
                      message: 'Biztosan törlöd ezt a havi bevétel tételt?',
                      onConfirm: () => onDelete(e),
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
