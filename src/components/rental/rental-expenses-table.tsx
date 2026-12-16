'use client';

import { ChevronDown, Hammer, Pencil, Trash2, Wrench } from 'lucide-react';
import classNames from 'classnames';
import { useSessionOpenIds } from './rental-disclosure';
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
  const [openIds, toggleOpen] = useSessionOpenIds('expenses');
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
      <ul className="divide-y divide-[#D9E2EF]">
        {sorted.map((e, index) => {
          const open = openIds.has(e.id);
          const propertyName = rentalCalculations.propertyById(properties, e.rentalPropertyId)?.name ?? '—';
          return (
          <li key={e.id} className="py-1 first:pt-0">
            <button
              type="button"
              onClick={() => toggleOpen(e.id)}
              aria-expanded={open}
              aria-label={`${propertyName} költség részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
              className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left max-sm:min-h-[64px] max-sm:flex-nowrap max-sm:py-2.5"
            >
              <IconPod icon={index % 2 === 0 ? Wrench : Hammer} tone={TONES[index % TONES.length]} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-[#13233B]">{propertyName}</span>
                <span className="hidden text-xs tabular-nums text-[#5A6B84] max-sm:block">
                  {rentalCalculations.expenseTypeLabel(e.expenseType)} · {formatDate(e.expenseDate)}
                </span>
              </span>
              <span className="max-sm:hidden">
                <StatusPill status="warning">{rentalCalculations.expenseTypeLabel(e.expenseType)}</StatusPill>
              </span>
              <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#13233B]">
                −{rentalCalculations.formatMoney(e.amount, e.currency)}
              </b>
              <ChevronDown size={16} aria-hidden className={classNames('shrink-0 text-[#5A6B84] transition-transform', open && 'rotate-180')} />
            </button>
            {open ? (
              <div className="space-y-2 pb-3 pl-11 pr-1 max-sm:pl-1">
                <p className="break-words text-xs text-[#5A6B84]">
                  {formatDate(e.expenseDate)}
                  {e.note ? ` · ${e.note}` : ''}
                </p>
                {!isReader ? (
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" className="min-h-11" aria-label="Költség szerkesztése" onClick={() => onEdit(e)}>
                      <Pencil size={14} /> Szerkesztés
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 text-[#B42332] hover:bg-[#FDEBEC] hover:text-[#B42332]"
                      aria-label="Költség törlése"
                      onClick={() =>
                        requestDelete({
                          title: 'Költség törlése',
                          message: 'Biztosan törlöd ezt a tulajdonosi költséget?',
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
      <p className="flex flex-wrap justify-between gap-2 border-t border-[#D9E2EF] pt-3 text-sm">
        <span className="font-semibold text-[#5A6B84]">Összesen a tárgyévben</span>
        <span className="whitespace-nowrap font-extrabold tabular-nums text-[#13233B]">
          {[...totalByCurrency.entries()]
            .map(([currency, total]) => rentalCalculations.formatMoney(total, currency))
            .join(' + ')}
        </span>
      </p>
    </div>
  );
}
