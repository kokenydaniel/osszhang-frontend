'use client';

import { useCallback } from 'react';
import { useBudgetStore } from '@/stores/budgetStore';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { useDebtsStore } from '@/stores/debtsStore';
import { useWalletStore } from '@/stores/useWalletStore';
import type { CashTransaction } from '@/types';
import { budgetClient, debtsClient, insuranceClient } from '@/lib/api-client';
import { today as todayDate } from '@/utils/dates';
import { isHouseholdReader } from '@/utils/household-role';
import { useAuthStore } from '@/stores/useAuthStore';
import { StatusCodes } from '@/types/api';
import type { UtilityBill } from '@/types';
import type { DashboardUnpaidItem } from '@/helpers/dashboard-types';
import { parseDebtInstallmentId } from '@/helpers/debt-budget';
import {
  buildCreateDebtPaymentPayload,
  buildUpdatePaymentPaidAtPayload,
  findInstallmentPaymentForPeriod,
} from '@/helpers/debt-installment-payments';
import {
  debtFromPaymentResult,
  paymentResultErrorMessage,
} from '@/lib/api-client/clients/debts-client';
import { useNotificationStore } from '@/stores/useNotificationStore';
import {
  parseInsurancePremiumId,
  withInsurancePeriodPaid,
} from '@/helpers/insurance-budget';
import { useInsuranceStore } from '@/stores/insuranceStore';

export function useDashboardPayActions() {
  const { user } = useAuthStore();
  const isReader = isHouseholdReader(user);
  const activeWalletId = useWalletStore((s) => s.activeWalletId);
  const transactions = useBudgetStore((s) => s.transactions);
  const setTransactions = useBudgetStore((s) => s.setTransactions);
  const bills = useUtilitiesStore((s) => s.bills);
  const patchBill = useUtilitiesStore((s) => s.patchBill);
  const debts = useDebtsStore((s) => s.debts);
  const patchDebt = useDebtsStore((s) => s.patchDebt);
  const addNotification = useNotificationStore((s) => s.addNotification);

  const handlePayItem = useCallback(
    async (item: DashboardUnpaidItem) => {
      if (isReader) return;
      const paidOn = todayDate();

      if (item.type === 'expense') {
        const installment = parseDebtInstallmentId(item.id);
        if (installment) {
          const debt = debts.find((d) => d.id === installment.debtId);
          if (!debt || activeWalletId === null) return;
          // One payment record: patch the existing installment when it
          // is already there, otherwise create it — never a second one.
          const existing = findInstallmentPaymentForPeriod(
            debt,
            installment.year,
            installment.month,
          );
          const amount =
            Math.abs(Number(item.amount) || 0) ||
            Math.abs(Number(debt.minimumPayment) || 0);
          const result =
            existing?.id != null
              ? await debtsClient.updatePayment(
                  debt.id,
                  existing.id,
                  buildUpdatePaymentPaidAtPayload(debt, existing, paidOn),
                )
              : existing || amount <= 0
                ? null
                : await debtsClient.createPayment(
                    debt.id,
                    buildCreateDebtPaymentPayload({
                      debt,
                      year: installment.year,
                      month: installment.month,
                      paidAt: paidOn,
                      amount,
                      kind: 'installment',
                    }),
                  );
          if (!result) return;
          const updated = debtFromPaymentResult(result);
          if (!updated) {
            addNotification(paymentResultErrorMessage(result), 'error');
            return;
          }
          patchDebt(debt.id, updated);
          return;
        }

        const insuranceLine = parseInsurancePremiumId(item.id);
        if (insuranceLine) {
          const policy = useInsuranceStore.getState().budgetPolicies.find((p) => p.id === insuranceLine.policyId);
          if (!policy) return;
          const nextPolicy = withInsurancePeriodPaid(policy, insuranceLine.year, insuranceLine.month);
          const res = await insuranceClient.update(policy.id, {
            paidBudgetPeriods: nextPolicy.paidBudgetPeriods,
          });
          if (!res || res[0] !== StatusCodes.Http200) return;
          useInsuranceStore.getState().upsertPolicy(res[1]);
          return;
        }

        if (typeof item.id !== 'number') return;
        await budgetClient.update(item.id, { paidDate: paidOn });
        const tx = transactions.find((t: CashTransaction) => t.id === item.id);
        if (tx && activeWalletId !== null) {
          setTransactions(
            transactions.map((t: CashTransaction) =>
              t.id === item.id ? { ...t, paidDate: paidOn } : t,
            ),
          );
        }
        return;
      }

      if (typeof item.id !== 'number') return;

      const previous = bills.find((bill) => bill.id === item.id);
      if (!previous) return;

      const optimistic = { ...previous, paidDate: paidOn };
      patchBill(item.id, optimistic as UtilityBill);

      try {
        const { utilitiesClient } = await import('@/lib/api-client');
        const updated = await utilitiesClient.update(item.id, { paidDate: paidOn });
        if (!updated || updated[0] !== StatusCodes.Http200) throw new Error('API Error');
        patchBill(item.id, updated[1] as UtilityBill);
      } catch (error) {
        patchBill(item.id, previous);
        console.error('[dashboard] utility bill pay failed', error);
      }
    },
    [activeWalletId, addNotification, bills, debts, isReader, patchBill, patchDebt, setTransactions, transactions],
  );

  return { handlePayItem, isReader };
}
