'use client';

import { History, Lock, Users } from 'lucide-react';
import { IconPod, ProgressBar, StatusPill } from '@/components/design';
import { savingsItemIcon } from './savings-item-icon';
import { SavingsRowActions } from './savings-row-actions';
import { formatHUF } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
import { goalNominalTargetHuf } from '@/calculations/savings-insights';
import type { SavingsAccount } from '@/types';

type SavingsGoalCardProps = {
  goal: SavingsAccount;
  inflationPercent: number;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
  selectedMonth: number;
  selectedYear: number;
};

/** Compact goal row: progress, remaining and monthly need in one row. */
export function SavingsGoalCard({
  goal,
  inflationPercent,
  updateSavingsAccount,
  deleteSavingsAccount,
  requestDelete,
  onOpenLedger,
  isReader,
  selectedMonth,
  selectedYear,
}: SavingsGoalCardProps) {
  const saved = savingsCalculations.computeBalance(goal);
  const progress = savingsCalculations.goalProgress(saved, goal.goalAmount);
  const remaining = savingsCalculations.goalRemaining(saved, goal.goalAmount);
  const monthlyNeeded = savingsCalculations.goalMonthlyNeeded(
    goal.ledger,
    goal.goalAmount,
    goal.targetDate,
    selectedYear,
    selectedMonth,
  );
  const itemIcon = savingsItemIcon(goal.institution, 'goal', goal.currency);
  const counted = goal.count_in_savings !== false;
  const walletIsShared = goal.wallet?.isShared ?? goal.wallet?.is_shared ?? true;
  const walletName = goal.wallet?.name ?? 'Kassza';
  const completed = progress >= 100;
  const now = new Date();
  const monthsToDeadline = goal.targetDate
    ? savingsCalculations.goalMonthsRemaining(
        goal.targetDate,
        now.getFullYear(),
        now.getMonth() + 1,
      )
    : null;
  const deadlinePassed = monthsToDeadline === 0 && !completed;
  const deadlineNear =
    monthsToDeadline !== null && monthsToDeadline > 0 && monthsToDeadline <= 3 && !completed;

  return (
    <article className="flex min-w-0 items-center gap-2 border-t border-[#DCE6F2] py-1 first:border-t-0 sm:gap-3">
      <button
        type="button"
        onClick={() => onOpenLedger(goal.id)}
        aria-label={`${goal.institution} cél mozgásai`}
        title="Mozgások"
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-[10px] px-1 py-1.5 text-left transition-colors hover:bg-[#F2F5F9] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] max-sm:gap-2.5"
      >
        <IconPod icon={itemIcon.icon} tone={completed ? 'success' : itemIcon.tone} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 truncate text-[15px] font-extrabold leading-tight text-[#13233A]" title={goal.institution}>
              {goal.institution}
            </span>
            {completed ? <StatusPill status="success">Teljesült</StatusPill> : null}
            {deadlineNear ? <StatusPill status="warning">Közel a határidő</StatusPill> : null}
            {deadlinePassed ? <StatusPill status="warning">Határidő elmúlt</StatusPill> : null}
            {!counted ? <StatusPill status="neutral">Nem számít bele</StatusPill> : null}
          </span>
          <ProgressBar
            value={saved}
            max={goal.goalAmount}
            size="sm"
            tone="goal"
            barClassName={deadlineNear || deadlinePassed ? 'bg-[#E8890C]' : undefined}
            ariaLabel={`${goal.institution} haladása: ${Math.round(progress)}%`}
            className="mt-2"
          />
          <span className="mt-1.5 block text-[12.5px] leading-snug text-[#64748B]">
            {completed ? (
              <>Célösszeg elérve</>
            ) : (
              <>
                Hátralévő{' '}
                <b className="tabular-nums text-[#13233A]">{formatHUF(remaining)}</b>
                {monthlyNeeded !== null && monthlyNeeded > 0 ? (
                  <>
                    {' '}· havi{' '}
                    <b className="tabular-nums text-[#13233A]">{formatHUF(monthlyNeeded)}</b>{' '}
                    kell
                  </>
                ) : null}
                {goal.targetDate ? (
                  <> · határidő {savingsCalculations.formatGoalDeadline(goal.targetDate)}</>
                ) : null}
              </>
            )}
          </span>
          {!completed &&
          goal.currency === 'HUF' &&
          inflationPercent > 0 &&
          monthsToDeadline !== null &&
          monthsToDeadline >= 6 ? (
            <span className="mt-1 block text-[12.5px] leading-snug text-[#64748B]">
              Mai áron {formatHUF(goal.goalAmount)} célhoz határidőre{' '}
              <b className="tabular-nums text-[#13233A]">
                {formatHUF(
                  goalNominalTargetHuf(goal.goalAmount, monthsToDeadline, inflationPercent),
                )}
              </b>{' '}
              kell, ha az infláció{' '}
              {inflationPercent.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}% marad.
            </span>
          ) : null}
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-tight text-[#64748B]">
            <span>
              {goal.owner} · {goal.currency}
            </span>
            <StatusPill status={walletIsShared ? 'info' : 'primary'}>
              {walletIsShared ? <Users size={11} aria-hidden /> : <Lock size={11} aria-hidden />}
              {walletIsShared ? 'Közös' : 'Privát'} · {walletName}
            </StatusPill>
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block whitespace-nowrap text-base font-extrabold leading-tight tabular-nums text-[#0B3D6E] max-sm:text-[15px]">
            {formatHUF(saved)}
          </span>
          <span className="mt-0.5 block whitespace-nowrap text-[12.5px] tabular-nums text-[#64748B]">
            / {formatHUF(goal.goalAmount)} · {Math.round(progress)}%
          </span>
        </span>
      </button>
      <SavingsRowActions
        itemLabel={`${goal.institution} cél`}
        actions={[{ label: 'Mozgások', icon: History, onSelect: () => onOpenLedger(goal.id) }]}
        counted={counted}
        onCountedChange={(checked) =>
          void updateSavingsAccount(goal.id, { count_in_savings: checked })
        }
        onDelete={() =>
          requestDelete({
            title: 'Cél törlése',
            message: `Biztosan törlöd a „${goal.institution}” megtakarítási célt (${formatHUF(saved)} / ${formatHUF(goal.goalAmount)}) és az összes mozgását? Ez a művelet nem vonható vissza.`,
            onConfirm: () => deleteSavingsAccount(goal.id),
          })
        }
        isReader={isReader}
      />
    </article>
  );
}
