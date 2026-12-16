'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { LedgerEntryAttachments } from '@/components/attachments/ledger-entry-attachments';
import { HELP } from '@/config/help';
import { today as todayDate } from '@/utils/dates';
import { formatDate, formatHUF, sortByEntryDateDesc } from '@/utils';
import classNames from 'classnames';
import { Check, Edit3, Pencil, Plus, Trash2 } from 'lucide-react';
import { budgetClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { isSavingsGoalTransaction, type CashTransaction, type LedgerEntry } from '@/types';
import { syncSavingsForWallet } from '@/helpers/wallet-data-sync';
import type { ConfirmDeleteOptions } from '@/hooks/useConfirmDelete';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';

export type BudgetLedgerModalTarget = {
  txId: number | string;
  isGoal: boolean;
  goalTitle: string;
  defaultAmount: string;
  defaultReason: string;
  /** Költésnapló entry to open straight in edit mode (row tap in the feed). */
  editEntryId?: number;
};

type BudgetLedgerFormValues = {
  ledgerAmount: string;
  ledgerReason: string;
  ledgerDate: string;
};

type BudgetLedgerModalProps = {
  open: boolean;
  target: BudgetLedgerModalTarget | null;
  ledgerItems: LedgerEntry[] | undefined;
  selectedYear: number;
  selectedMonth: number;
  activeWalletId: number | null;
  isReader?: boolean;
  onClose: () => void;
  onSaved: (updated: CashTransaction, isGoal: boolean) => void;
  requestDelete: (options: ConfirmDeleteOptions) => void;
};

export function BudgetLedgerModal({
  open,
  target,
  ledgerItems,
  selectedYear,
  selectedMonth,
  activeWalletId,
  isReader = false,
  onClose,
  onSaved,
  requestDelete,
}: BudgetLedgerModalProps) {
  const isGoal = target?.isGoal ?? false;
  const [editingLedgerId, setEditingLedgerId] = useState<number | null>(null);

  const form = useForm<BudgetLedgerFormValues>({
    defaultValues: { ledgerAmount: '', ledgerReason: '', ledgerDate: todayDate() },
  });

  const { register, handleSubmit, reset, control, formState } = form;
  const ledgerAmount = form.watch('ledgerAmount');

  const appliedEditEntryRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !target) return;
    setEditingLedgerId(null);
    appliedEditEntryRef.current = null;
    reset({
      ledgerAmount: target.defaultAmount,
      ledgerReason: target.defaultReason,
      ledgerDate: todayDate(),
    });
  }, [open, target, reset]);

  // Entry tapped in the feed: prefill that entry for editing once the
  // ledger items are available (applied once per open, never while typing).
  useEffect(() => {
    if (!open || !target?.editEntryId || target.isGoal) return;
    const key = `${target.txId}:${target.editEntryId}`;
    if (appliedEditEntryRef.current === key) return;
    const item = ledgerItems?.find((entry) => entry.id === target.editEntryId);
    if (!item) return;
    appliedEditEntryRef.current = key;
    setEditingLedgerId(item.id);
    reset({
      ledgerAmount: String(Math.abs(item.amount)),
      ledgerReason: item.reason,
      ledgerDate: item.date,
    });
  }, [open, target, ledgerItems, reset]);

  const clearForm = () => {
    if (!target) return;
    setEditingLedgerId(null);
    reset({
      ledgerAmount: target.defaultAmount,
      ledgerReason: target.defaultReason,
      ledgerDate: todayDate(),
    });
  };

  const startEditLedger = (item: LedgerEntry) => {
    setEditingLedgerId(item.id);
    reset({
      ledgerAmount: String(Math.abs(item.amount)),
      ledgerReason: item.reason,
      ledgerDate: item.date,
    });
  };

  const submit = handleSubmit(async (values) => {
    if (!target || isReader) return;

    const cleanAmount = values.ledgerAmount.replace(',', '.');
    const amtNum = Number(cleanAmount);
    if (!amtNum || amtNum <= 0) {
      form.setError('ledgerAmount', { message: 'Az összeg legalább 1 Ft kell legyen.' });
      return;
    }

    const isGoalPayment = target.isGoal || isSavingsGoalTransaction({ id: target.txId });
    const monthDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
    const amt = isGoalPayment ? Math.abs(amtNum) : -Math.abs(amtNum);
    const entryDate = isGoalPayment ? monthDate : values.ledgerDate;
    const reason = values.ledgerReason || (isGoalPayment ? 'Költségvetés – havi befizetés' : '');

    const res =
      editingLedgerId !== null && !isGoalPayment
        ? await budgetClient.updateItem(target.txId, editingLedgerId, {
            date: entryDate,
            amount: amt,
            reason,
          })
        : await budgetClient.addItem(target.txId, {
            date: entryDate,
            amount: amt,
            reason,
          });

    if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
      form.setError('root', { message: 'A rögzítés nem sikerült.' });
      return;
    }

    if (isGoalPayment && activeWalletId !== null) {
      void syncSavingsForWallet(activeWalletId);
    }

    onSaved(res[1], isGoalPayment);
    if (isGoalPayment) {
      onClose();
    } else {
      clearForm();
    }
  });

  const deleteLedgerEntry = async (item: LedgerEntry) => {
    if (!target || isReader) return;
    const res = await budgetClient.deleteItem(target.txId, item.id);
    if (!res || res[0] !== StatusCodes.Http200) {
      form.setError('root', { message: 'A törlés nem sikerült.' });
      return;
    }
    if (isGoal && activeWalletId !== null) {
      void syncSavingsForWallet(activeWalletId);
    }
    onSaved(res[1], isGoal);
    if (editingLedgerId === item.id) clearForm();
  };

  if (!target) return null;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={
        isGoal
          ? `Befizetés: ${target.goalTitle}`
          : editingLedgerId
            ? 'Költés szerkesztése'
            : 'Költés rögzítése'
      }
      description={
        isReader
          ? 'Olvasó jogosultság: csak megtekintés, módosítás nem engedélyezett.'
          : isGoal
            ? 'A tervezett havi összeg előre kitöltve — ellenőrizd, majd mentsd a befizetést.'
            : editingLedgerId
              ? 'A kiválasztott költést módosítod — mentés után a keret felhasználása is frissül.'
              : HELP.budget.ledgerModalIntro
      }
    >
      <form onSubmit={submit} className="flex min-w-0 flex-col gap-4">
        {!isReader ? (<>
        {formState.errors.root?.message ? (
          <p className="text-sm text-destructive">{formState.errors.root.message}</p>
        ) : null}

        <div className="space-y-1.5">
          <FieldLabel
            info={HELP.budget.ledgerAmount}
            hint={
              isGoal
                ? 'A hónapra tervezett megtakarítási összeg — módosíthatod, ha más összeget fizetsz be.'
                : 'Egy konkrét vásárlás / költés összege — összeadódik a „felhasználva” sávban.'
            }
          >
            {isGoal ? 'Befizetés összege' : 'Összeg (felhasznált)'}
          </FieldLabel>
          <Input type="number" placeholder="0" step="any" className="min-h-11" {...register('ledgerAmount', { required: true })} />
          {formState.errors.ledgerAmount ? (
            <p className="text-xs text-destructive">{formState.errors.ledgerAmount.message}</p>
          ) : null}
        </div>

        {!isGoal ? (
          <div className="space-y-1.5">
            <FieldLabel info={HELP.budget.date} hint="Mikor történt a költés.">
              Dátum
            </FieldLabel>
            <Controller
              control={control}
              name="ledgerDate"
              rules={{ required: true }}
              render={({ field }) => (
                <DatePicker value={field.value} onChange={field.onChange} placeholder="Válassz dátumot" />
              )}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <FieldLabel
            info={HELP.budget.ledgerNote}
            hint={isGoal ? 'Automatikusan kitöltve a cél nevével.' : 'pl. „Aldi 12.450 Ft” — később visszakereshető.'}
          >
            Megjegyzés
          </FieldLabel>
          <Input
            placeholder={isGoal ? 'Költségvetés – cél neve' : 'pl. Heti bevásárlás'}
            className="min-h-11"
            {...register('ledgerReason')}
          />
        </div>

        <ModalFormFooter
          onCancel={onClose}
          cancelLabel="Bezárás"
          submitLabel={isGoal || editingLedgerId ? 'Mentés' : 'Rögzítés'}
          submitIcon={
            isGoal ? <Check size={13} /> : editingLedgerId ? <Pencil size={13} /> : <Plus size={13} />
          }
          loading={formState.isSubmitting}
          submitDisabled={
            !ledgerAmount.trim() || Number(ledgerAmount.replace(',', '.')) <= 0
          }
        />

        </>) : null}
        {!isGoal ? (
          <BudgetLedgerHistory
            items={ledgerItems}
            heading="Költésnapló"
            emptyText="Még nincs rögzített költés."
            editingId={editingLedgerId}
            actions={
              isReader
                ? undefined
                : (item) => (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 shrink-0 text-[#5A6B84] hover:bg-[#E3EEF9] hover:text-[#125E9F]"
                        aria-label={`${item.reason} költés szerkesztése`}
                        title="Szerkesztés"
                        onClick={() => startEditLedger(item)}
                      >
                        <Edit3 size={17} aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 shrink-0 text-[#5A6B84] hover:bg-[#FDEBEC] hover:text-[#B42332]"
                        aria-label={`${item.reason} költés törlése`}
                        title="Törlés"
                        onClick={() =>
                          requestDelete({
                            title: 'Költés törlése',
                            message: `Törlöd ezt a költést? ${item.reason} · ${formatHUF(item.amount)} · ${formatDate(item.date)}. A csatolt nyugta képe is törlődik. Ezt nem lehet visszavonni.`,
                            onConfirm: () => deleteLedgerEntry(item),
                          })
                        }
                      >
                        <Trash2 size={17} aria-hidden />
                      </Button>
                    </>
                  )
            }
            rowFooter={(item) => {
              const txId = target?.txId;
              const transactionId =
                typeof txId === 'number' && Number.isFinite(txId)
                  ? txId
                  : typeof txId === 'string' && /^\d+$/.test(txId)
                    ? Number(txId)
                    : undefined;
              return (
                <LedgerEntryAttachments
                  ledgerEntryId={item.id}
                  transactionId={transactionId}
                  compact
                />
              );
            }}
          />
        ) : (
          <BudgetLedgerHistory
            items={ledgerItems}
            heading="Befizetések"
            emptyText="Még nincs befizetés."
            actions={
              isReader
                ? undefined
                : (item) => (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 text-[#5A6B84] hover:bg-[#FDEBEC] hover:text-[#B42332]"
                      aria-label={`${item.reason} befizetés törlése`}
                      title="Törlés"
                      onClick={() =>
                        requestDelete({
                          title: 'Befizetés törlése',
                          message: `Törlöd a „${item.reason}" befizetést (${formatHUF(item.amount)})? A cél összege is frissül. Ezt nem lehet visszavonni.`,
                          onConfirm: () => deleteLedgerEntry(item),
                        })
                      }
                    >
                      <Trash2 size={17} aria-hidden />
                    </Button>
                  )
            }
          />
        )}
      </form>
    </Modal>
  );
}

/**
 * Költésnapló history inside the budget ledger modal. Local (not the shared
 * panel) so each entry gets a stacked mobile row: reason wraps, date and
 * amount stay nowrap on their own line, edit/delete are 44px icon
 * buttons (aria-label + tooltip) at the row's end.
 */
function BudgetLedgerHistory({
  items,
  heading,
  emptyText,
  editingId,
  actions,
  rowFooter,
}: {
  items?: LedgerEntry[];
  heading: string;
  emptyText: string;
  editingId?: number | null;
  actions?: (item: LedgerEntry) => React.ReactNode;
  rowFooter?: (item: LedgerEntry) => React.ReactNode;
}) {
  const sorted = items
    ? sortByEntryDateDesc(items, (item) => item.date, (item) => item.id)
    : [];
  return (
    <div className="min-w-0 border-t border-[#D9E2EF] pt-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">
        {heading}
      </p>
      <div className="flex max-h-[320px] min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain">
        {sorted.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-[#D9E2EF] px-4 py-5 text-center text-sm text-[#5A6B84]">
            {emptyText}
          </p>
        ) : (
          sorted.map((item) => (
            <div
              key={item.id}
              className={classNames(
                'min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white px-3.5 py-3',
                editingId === item.id && 'bg-[#E3EEF9]/60 ring-1 ring-[#1673C4]/30',
              )}
            >
              <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#13233B]">
                {item.reason}
              </p>
              <div className="mt-1 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="whitespace-nowrap text-[13px] tabular-nums text-[#5A6B84]">
                  {formatDate(item.date)}
                </span>
                <b
                  className={classNames(
                    'shrink-0 whitespace-nowrap text-sm tabular-nums',
                    item.amount >= 0 ? 'text-[#177A4C]' : 'text-[#B42332]',
                  )}
                >
                  {item.amount >= 0 ? '+' : ''}
                  {formatHUF(item.amount)}
                </b>
              </div>
              {actions ? (
                <div className="mt-1 flex min-w-0 justify-end gap-1">{actions(item)}</div>
              ) : null}
              {rowFooter ? (
                <div className="mt-2 border-t border-[#D9E2EF] pt-2">{rowFooter(item)}</div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
