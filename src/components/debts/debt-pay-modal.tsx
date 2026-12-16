'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { formatHUF } from '@/utils';
import { today, yearMonthPrefix } from '@/utils/dates';
import { Modal } from '@/components/ui/Modal';
import { debtsClient } from '@/lib/api-client';
import {
  debtFromPaymentResult,
  paymentResultErrorMessage,
} from '@/lib/api-client/clients/debts-client';
import { debtsCalculations } from '@/calculations/debts';
import {
  buildCreateDebtPaymentPayload,
  estimateDebtPaymentBreakdown,
  findInstallmentPaymentForPeriod,
  formatInstallmentPeriodLabel,
  paymentKind,
} from '@/helpers/debt-installment-payments';
import type { Debt, DebtInstallmentPayment, DebtPaymentKind } from '@/types';
import { DebtPayForm, type DebtPayFormValues } from './debt-pay-form';

export type DebtPaidMeta = {
  paidAt: string;
  periodLabel: string;
  amount: number;
  kind: DebtPaymentKind;
  edited: boolean;
};

type DebtPayModalProps = {
  open: boolean;
  debt: Debt | null;
  selectedYear: number;
  selectedMonth: number;
  /** When set, the modal edits this payment instead of creating a new one. */
  editingPayment?: DebtInstallmentPayment | null;
  overlayZIndex?: number;
  onClose: () => void;
  onPaid: (debt: Debt, meta: DebtPaidMeta) => void;
};

function parseAmount(raw: string): number | null {
  const value = Number(String(raw).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

function valuesFor(
  debt: Debt,
  selectedYear: number,
  selectedMonth: number,
  editingPayment: DebtInstallmentPayment | null,
): DebtPayFormValues {
  if (editingPayment) {
    const kind = paymentKind(editingPayment);
    const hasBreakdown =
      editingPayment.principalAmount != null ||
      editingPayment.interestAmount != null ||
      editingPayment.feeAmount != null;
    const breakdown = hasBreakdown
      ? {
          principalAmount: Number(editingPayment.principalAmount) || 0,
          interestAmount: Number(editingPayment.interestAmount) || 0,
          feeAmount: Number(editingPayment.feeAmount) || 0,
        }
      : estimateDebtPaymentBreakdown(debt, editingPayment.amount, kind, {
          remainingBefore:
            debtsCalculations.remaining(debt) + Math.abs(Number(editingPayment.amount) || 0),
        });
    return {
      payKind: kind,
      payAmount: String(editingPayment.amount),
      payDate: editingPayment.paidAt?.slice(0, 10) || today(),
      payNote: editingPayment.note ?? '',
      principalAmount: String(breakdown.principalAmount),
      interestAmount: String(breakdown.interestAmount),
      feeAmount: String(breakdown.feeAmount),
    };
  }

  // No installment yet for the period: this is the regular monthly
  // payment. If it is already recorded, a new payment can only be an
  // extra prepayment, so that is the default.
  const kind: DebtPaymentKind = findInstallmentPaymentForPeriod(
    debt,
    selectedYear,
    selectedMonth,
  )
    ? 'extra'
    : 'installment';
  const amount =
    kind === 'installment' && debt.minimumPayment ? Number(debt.minimumPayment) : 0;
  const breakdown = estimateDebtPaymentBreakdown(debt, amount, kind);
  return {
    payKind: kind,
    payAmount: amount > 0 ? String(amount) : '',
    payDate: today(),
    payNote: '',
    principalAmount: String(breakdown.principalAmount),
    interestAmount: String(breakdown.interestAmount),
    feeAmount: String(breakdown.feeAmount),
  };
}

export function DebtPayModal({
  open,
  debt,
  selectedYear,
  selectedMonth,
  editingPayment = null,
  overlayZIndex,
  onClose,
  onPaid,
}: DebtPayModalProps) {
  const form = useForm<DebtPayFormValues>({
    defaultValues: {
      payKind: 'installment',
      payAmount: '',
      payDate: today(),
      payNote: '',
      principalAmount: '0',
      interestAmount: '0',
      feeAmount: '0',
    },
  });

  useEffect(() => {
    if (!open || !debt) return;
    form.reset(valuesFor(debt, selectedYear, selectedMonth, editingPayment));
  }, [open, debt, selectedYear, selectedMonth, editingPayment, form]);

  const submit = form.handleSubmit(async (values) => {
    if (!debt) return;

    const amount = debtsCalculations.parsePaymentAmount(values.payAmount);
    if (!amount) {
      form.setError('payAmount', {
        message: 'A befizetés összege legalább 1 Ft kell legyen.',
      });
      return;
    }
    if (!values.payDate) {
      form.setError('root', { message: 'Add meg a befizetés napját.' });
      return;
    }

    const principalAmount = parseAmount(values.principalAmount);
    const interestAmount = parseAmount(values.interestAmount);
    const feeAmount = parseAmount(values.feeAmount);
    if (
      principalAmount === null ||
      interestAmount === null ||
      feeAmount === null ||
      principalAmount < 0 ||
      interestAmount < 0 ||
      feeAmount < 0
    ) {
      form.setError('principalAmount', {
        message: 'A tőke, a kamat és a díj nem lehet negatív.',
      });
      return;
    }
    if (Math.abs(principalAmount + interestAmount + feeAmount - amount) > 0.01) {
      form.setError('principalAmount', {
        message: 'A tőke + kamat + díj összegének egyeznie kell a befizetés összegével.',
      });
      return;
    }

    const payload = buildCreateDebtPaymentPayload({
      debt,
      year: selectedYear,
      month: selectedMonth,
      paidAt: values.payDate,
      amount,
      kind: values.payKind,
      breakdown: { principalAmount, interestAmount, feeAmount },
      note: values.payNote,
    });

    const result =
      editingPayment?.id != null
        ? await debtsClient.updatePayment(debt.id, editingPayment.id, payload)
        : editingPayment
          ? null
          : await debtsClient.createPayment(debt.id, payload);

    if (!result) {
      form.setError('root', {
        message:
          'Ez a régi befizetés még nem szerkeszthető itt, mert nincs azonosítója. Frissítsd az oldalt, vagy rögzítsd újra.',
      });
      return;
    }

    const updated = debtFromPaymentResult(result);
    if (!updated) {
      // Includes the 409 duplicate-installment message from the backend.
      form.setError('root', { message: paymentResultErrorMessage(result) });
      return;
    }

    onPaid(updated, {
      paidAt: values.payDate,
      periodLabel: formatInstallmentPeriodLabel(
        yearMonthPrefix(selectedYear, selectedMonth),
      ),
      amount,
      kind: values.payKind,
      edited: !!editingPayment,
    });
    onClose();
  });

  if (!debt) return null;

  const remaining = debtsCalculations.remaining(debt);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      overlayZIndex={overlayZIndex}
      title={editingPayment ? 'Befizetés szerkesztése' : 'Befizetés rögzítése'}
      description={`${debt.name} · ${formatHUF(remaining)} van hátra · ${formatInstallmentPeriodLabel(yearMonthPrefix(selectedYear, selectedMonth))}`}
    >
      <DebtPayForm
        form={form}
        debt={debt}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        editingPayment={editingPayment}
        onCancel={onClose}
        onSubmit={submit}
      />
    </Modal>
  );
}
