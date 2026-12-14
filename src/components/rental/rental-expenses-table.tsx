'use client';

import { Hammer, Pencil, Trash2, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, IconPod, StatusPill, type IconPodTone } from '@/components/design';
import { rentalCalculations } from '@/calculations/rental';
import { formatDate, sortByEntryDateDesc } from '@/utils/dates';
import type { RentalExpense, RentalProperty } from '@/types/rental';
import type { useConfirmDelete } from '@/hooks/useConfirmDelete';

type Props = {
  expenses: RentalExpense[];
  properties: RentalProperty[];
  isReader: boolean;
  onEdit: (e: RentalExpense) => void;
  requestDelete: ReturnType<typeof useConfirmDelete>['requestDelete'];
  onDelete: (e: RentalExpense) => void | Promise<void>;
};

const TONES: IconPodTone[] = ['warning', 'info', 'primary', 'danger'];

export function RentalExpensesTable({
  expenses,
  properties,
  isReader,
  onEdit,
  requestDelete,
  onDelete,
}: Props) {
  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={Wrench}
        title="Nincs tulajdonosi költség"
        description="Felújítás, karbantartás, társasházi közös költség (ha te fizeted) — külön a bérlő által fizetett díjtól."
      />
    );
  }

  const sorted = sortByEntryDateDesc(expenses, (e) => e.expenseDate, (e) => e.id);
  const totalByCurrency = new Map<string, number>();
  for (const e of expenses) {
    totalByCurrency.set(e.currency, (totalByCurrency.get(e.currency) ?? 0) + e.amount);
  }

  return (
    <div>
      <ul className="divide-y divide-[#E6E3F2]">
        {sorted.map((e, index) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-1">
            <IconPod icon={index % 2 === 0 ? Wrench : Hammer} tone={TONES[index % TONES.length]} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#211D33]">
                {rentalCalculations.propertyById(properties, e.rentalPropertyId)?.name ?? '—'}
              </p>
              <p className="text-xs text-[#6E6A82]">
                {formatDate(e.expenseDate)}
                {e.note ? ` · ${e.note}` : ''}
              </p>
            </div>
            <StatusPill status="warning">{rentalCalculations.expenseTypeLabel(e.expenseType)}</StatusPill>
            <span className="shrink-0 whitespace-nowrap text-[15px] font-extrabold tabular-nums text-[#211D33]">
              −{rentalCalculations.formatMoney(e.amount, e.currency)}
            </span>
            {!isReader ? (
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Költség szerkesztése" onClick={() => onEdit(e)}>
                  <Pencil size={14} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Költség törlése"
                  onClick={() =>
                    requestDelete({
                      title: 'Költség törlése',
                      message: 'Biztosan törlöd ezt a tulajdonosi költséget?',
                      onConfirm: () => onDelete(e),
                    })
                  }
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap justify-between gap-2 border-t border-[#E6E3F2] pt-3 text-sm">
        <span className="font-semibold text-[#6E6A82]">Összesen a tárgyévben</span>
        <span className="whitespace-nowrap font-extrabold tabular-nums text-[#211D33]">
          {[...totalByCurrency.entries()]
            .map(([currency, total]) => rentalCalculations.formatMoney(total, currency))
            .join(' + ')}
        </span>
      </p>
    </div>
  );
}
