'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import type { MissedIncomeSummary } from '@/calculations/budget-income';

type BudgetMissedIncomeBannerProps = {
  summary: MissedIncomeSummary | null;
};

/**
 * Compact one-line missed-income notice (approved budget preview): the
 * page only shows count + total, the month-by-month breakdown opens in
 * a modal instead of occupying permanent space. Same pattern on the
 * dashboard, where the modal also links through to the budget page.
 */
function MissedIncomeNotice({
  summary,
  showBudgetLink = false,
}: {
  summary: MissedIncomeSummary;
  showBudgetLink?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-[#F3D3A7] bg-[#FFF3E0] px-3.5 py-2 text-sm text-[#7C4A03]">
        <span className="inline-flex min-w-0 items-center gap-2">
          <AlertTriangle size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0">
            <b>Elmaradt bevétel:</b> {summary.itemCount} hónap · összesen{' '}
            <b className="whitespace-nowrap tabular-nums">{formatHUF(summary.totalMissed)}</b>
          </span>
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="ml-auto inline-flex min-h-11 shrink-0 items-center rounded-[8px] border border-[#E8C48F] bg-white px-3 text-[13px] font-bold text-[#7C4A03] hover:bg-[#FFF8EC]"
        >
          Részletek
        </button>
      </div>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Elmaradt bevétel"
        description={summary.headlineDescription}
        size="sm"
      >
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="flex min-w-0 flex-col divide-y divide-[#D9E2EF]">
            {summary.items.map((item) => (
              <li
                key={`${item.transactionId}-${item.dueDate}`}
                className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="min-w-0">
                  <b className="text-[#13233B]">{item.monthLabel}</b>{' '}
                  <span className="text-[#5A6B84]">{item.description || item.category}</span>
                </span>
                <b className="shrink-0 whitespace-nowrap tabular-nums text-[#B42332]">
                  {formatHUF(item.amount)}
                </b>
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 items-center justify-between gap-3 border-t border-[#D9E2EF] pt-3 text-sm">
            <span className="text-[#5A6B84]">Összesen ({summary.periodLabel})</span>
            <b className="shrink-0 whitespace-nowrap tabular-nums text-[#B42332]">
              {formatHUF(summary.totalMissed)}
            </b>
          </div>
          <p className="text-[13px] leading-snug text-[#5A6B84]">{HELP.budget.missedIncome}</p>
          <div className="flex flex-wrap justify-end gap-2">
            {showBudgetLink ? (
              <Button asChild variant="outline" className="min-h-11">
                <Link href="/budget">
                  Költségvetés megnyitása <ChevronRight size={14} aria-hidden />
                </Link>
              </Button>
            ) : null}
            <Button type="button" className="min-h-11" onClick={() => setOpen(false)}>
              Bezárás
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function BudgetMissedIncomeBanner({ summary }: BudgetMissedIncomeBannerProps) {
  if (!summary) return null;
  return <MissedIncomeNotice summary={summary} />;
}

export function DashboardMissedIncomeBanner({ summary }: BudgetMissedIncomeBannerProps) {
  if (!summary) return null;
  return <MissedIncomeNotice summary={summary} showBudgetLink />;
}
