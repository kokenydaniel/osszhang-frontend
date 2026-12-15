'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { HELP } from '@/config/help';
import { today as todayIso } from '@/utils/dates';
import { budgetClient, sharingClient } from '@/lib/api-client';
import { transactionSharingFields } from '@/calculations/sharing';
import type { HouseholdSharing } from '@/types';
import { getActiveWalletId } from '@/helpers/wallet';
import { resolveDefaultCurrency } from '@/settings/budget';
import { useAuthStore } from '@/stores/useAuthStore';
import { StatusCodes } from '@/types/api';
import { aiHelpers } from '@/helpers/ai-helpers';
import type { CashTransaction } from '@/types';
import { TransactionAttachments } from '@/components/attachments/transaction-attachments';
import {
  BudgetTransactionForm,
  type BudgetTransactionFormValues,
} from './budget-transaction-form';

function valuesFromTransaction(tx: CashTransaction): BudgetTransactionFormValues {
  return {
    txType: tx.type,
    txCat: tx.category,
    txDesc: tx.description,
    txAmount: tx.amount.toString(),
    txCurrency: tx.currency ?? 'HUF',
    txDue: tx.dueDate,
    txIsBudget: tx.isBudget || false,
    txIsReserve: tx.isReserve || false,
    txPayerUserId: tx.payerUserId != null ? String(tx.payerUserId) : '',
    txSharingRule: tx.sharingRule ?? '',
  };
}

function emptyValues(
  categories: string[],
  defaultType: 'income' | 'expense',
  defaultCurrency: ReturnType<typeof resolveDefaultCurrency>,
  currentUserId?: number,
): BudgetTransactionFormValues {
  return {
    txType: defaultType,
    txCat: categories[0] || '',
    txDesc: '',
    txAmount: '',
    txCurrency: defaultCurrency,
    txDue: todayIso(),
    txIsBudget: false,
    txIsReserve: false,
    txPayerUserId: currentUserId != null ? String(currentUserId) : '',
    txSharingRule: '',
  };
}

export type BudgetTxModalTarget =
  | { mode: 'create'; defaultType?: 'income' | 'expense' }
  | { mode: 'edit'; transaction: CashTransaction };

type BudgetTransactionModalProps = {
  open: boolean;
  target: BudgetTxModalTarget | null;
  categories: string[];
  isReader?: boolean;
  onClose: () => void;
  onSaved: (tx: CashTransaction, mode: 'create' | 'update') => void;
  /** Delete the edited tétel/keret (confirm handled by the caller). */
  onDelete?: (tx: CashTransaction) => void;
};

export function BudgetTransactionModal({
  open,
  target,
  categories,
  isReader = false,
  onClose,
  onSaved,
  onDelete,
}: BudgetTransactionModalProps) {
  const household = useAuthStore((s) => s.user?.household);
  const currentUserId = useAuthStore((s) => s.user?.id);
  const defaultCurrency = resolveDefaultCurrency(household);
  const [isCategoryLoading, setIsCategoryLoading] = useState(false);
  const [sharing, setSharing] = useState<HouseholdSharing | null>(null);
  const isEdit = target?.mode === 'edit';
  const editTx = isEdit ? target.transaction : null;

  const form = useForm<BudgetTransactionFormValues>({
    defaultValues: emptyValues(categories, 'expense', defaultCurrency, currentUserId),
  });

  const txType = form.watch('txType');
  const txIsBudget = form.watch('txIsBudget');
  const txIsReserve = form.watch('txIsReserve');

  useEffect(() => {
    if (!open || !target) return;
    if (target.mode === 'edit') {
      form.reset(valuesFromTransaction(target.transaction));
    } else {
      form.reset(
        emptyValues(categories, target.defaultType ?? 'expense', defaultCurrency, currentUserId),
      );
    }
  }, [open, target, categories, defaultCurrency, currentUserId, form]);

  // Lazily load the pot sharing when the modal opens. On failure the form
  // stays exactly as before (fully shared, no payer/rule fields).
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void sharingClient
      .getSharing()
      .then((res) => {
        if (!cancelled) setSharing(res && res[0] === StatusCodes.Http200 ? res[1] : null);
      })
      .catch(() => {
        if (!cancelled) setSharing(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleAutoCategory = async () => {
    const desc = form.getValues('txDesc').trim();
    if (!desc) return;
    setIsCategoryLoading(true);
    try {
      const category = await aiHelpers.autoCategorizeTransaction({
        description: desc,
        type: form.getValues('txType'),
        amount: form.getValues('txAmount') ? Number(form.getValues('txAmount')) : undefined,
        candidate_categories: categories,
      });
      if (category) form.setValue('txCat', category);
    } finally {
      setIsCategoryLoading(false);
    }
  };

  const submit = form.handleSubmit(async (values) => {
    if (isReader) return;
    const cleanAmount = values.txAmount.replace(',', '.');
    const walletId = getActiveWalletId() ?? undefined;
    const data = {
      type: values.txType,
      description: values.txDesc,
      category: values.txCat,
      amount: Number(cleanAmount),
      currency: values.txCurrency || 'HUF',
      dueDate: values.txDue,
      isBudget: values.txIsBudget,
      isReserve: values.txIsReserve,
      paidDate: editTx?.paidDate ?? null,
      walletId,
      ...transactionSharingFields({
        mode: sharing?.mode,
        type: values.txType,
        payerUserId: values.txPayerUserId ? Number(values.txPayerUserId) : null,
        sharingRule: values.txSharingRule,
      }),
    };

    if (isEdit && editTx) {
      const res = await budgetClient.update(Number(editTx.id), data);
      if (!res || res[0] !== StatusCodes.Http200) {
        form.setError('root', { message: 'A tétel mentése nem sikerült.' });
        return;
      }
      onSaved(res[1], 'update');
      onClose();
      return;
    }

    const res = await budgetClient.create(data);
    if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
      form.setError('root', { message: 'A tétel mentése nem sikerült.' });
      return;
    }
    onSaved(res[1], 'create');
    onClose();
  });

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={
        isEdit
          ? editTx?.isBudget
            ? 'Keret szerkesztése'
            : 'Tétel szerkesztése'
          : 'Új tétel'
      }
      description={
        isReader
          ? 'Olvasó jogosultság: csak megtekintés, módosítás nem engedélyezett.'
          : HELP.budget.txTypeIntro
      }
      contentKey={`${txType}-${txIsBudget}-${txIsReserve}-${sharing?.mode ?? 'unknown'}`}
    >
      <div className="flex min-w-0 flex-col gap-3">
        <BudgetTransactionForm
          form={form}
          categories={categories}
          isEdit={isEdit}
          isCategoryLoading={isCategoryLoading}
          onAutoCategory={() => void handleAutoCategory()}
          onCancel={onClose}
          onSubmit={submit}
          sharing={sharing}
        />
        {isEdit && editTx && !editTx.isBudget && /^\d+$/.test(String(editTx.id)) ? (
          <TransactionAttachments transactionId={Number(editTx.id)} readOnly={isReader} />
        ) : null}
        {isEdit && editTx && !isReader && onDelete ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full text-[#B42332] hover:bg-[#FDEBEC]"
            aria-label={editTx.isBudget ? `${editTx.description} keret törlése` : `${editTx.description} tétel törlése`}
            onClick={() => onDelete(editTx)}
          >
            <Trash2 size={15} /> {editTx.isBudget ? 'Keret törlése' : 'Tétel törlése'}
          </Button>
        ) : null}
      </div>
    </Modal>
  );
}
