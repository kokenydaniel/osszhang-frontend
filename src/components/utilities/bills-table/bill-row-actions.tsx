'use client';

import { Edit3, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { formatHUF } from '@/utils';
import { utilitiesClient } from '@/lib/api-client';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { StatusCodes } from '@/types/api';
import type { UtilityBill } from '@/types';

type BillRowActionsProps = {
  bill: UtilityBill;
  onEdit: (bill: UtilityBill) => void;
  onDeleted: () => void;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  /** `labelled` = mobil kártyán szöveges, legalább 44px magas gombok. */
  variant?: 'icon' | 'labelled';
};

export function BillRowActions({
  bill,
  onEdit,
  onDeleted,
  requestDelete,
  variant = 'icon',
}: BillRowActionsProps) {
  const { addNotification } = useNotificationStore();

  const handleDelete = () =>
    requestDelete({
      title: 'Rezsi tétel törlése',
      message: `Biztosan törlöd a „${bill.type}” számlát (${formatHUF(bill.total)})? Ez a művelet nem vonható vissza.`,
      onConfirm: async () => {
        try {
          const res = await utilitiesClient.delete(bill.id);
          if (
            !res ||
            (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)
          ) {
            throw new Error('API Error');
          }
          useUtilitiesStore.getState().removeBill(bill.id);
          addNotification('Rezsi tétel törölve.', 'success');
          onDeleted();
        } catch {
          addNotification('A törlés nem sikerült.', 'error');
        }
      },
    });

  if (variant === 'labelled') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 flex-1 px-2.5 sm:flex-none"
          aria-label={`${bill.type} szerkesztése`}
          onClick={() => onEdit(bill)}
        >
          <Edit3 size={13} aria-hidden /> Szerkesztés
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 flex-1 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive sm:flex-none"
          aria-label={`${bill.type} törlése`}
          onClick={handleDelete}
        >
          <Trash2 size={13} aria-hidden /> Törlés
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-end gap-0.5">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        title="Szerkesztés"
        aria-label={`${bill.type} szerkesztése`}
        onClick={() => onEdit(bill)}
        className="h-11 w-11 shrink-0 rounded-[10px] border border-[#D9E2EF] bg-white text-[#40596F] hover:text-foreground"
      >
        <Edit3 size={13} aria-hidden />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        title="Törlés"
        aria-label={`${bill.type} törlése`}
        onClick={handleDelete}
        className="h-11 w-11 shrink-0 rounded-[10px] border border-[#D9E2EF] bg-white text-[#40596F] hover:text-destructive"
      >
        <Trash2 size={13} aria-hidden />
      </Button>
    </div>
  );
}
