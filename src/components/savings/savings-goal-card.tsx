'use client';

import { History, Lock, MapPinned, Users } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { IconPod, MiniSwitch, ProgressBar, StatusPill, metricLabelClassName } from '@/components/design';
import { savingsItemIcon } from './savings-item-icon';
import { formatHUF } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
import { SAVINGS_INCLUDE_IN_SUMMARY_SWITCH } from './savings-ui';
import type { SavingsAccount } from '@/types';

type SavingsGoalCardProps = {
  goal: SavingsAccount;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
  selectedMonth: number;
  selectedYear: number;
};

function WalletBadge({ isShared, name }: { isShared: boolean; name: string }) {
  return (
    <StatusPill status={isShared ? 'info' : 'primary'}>
      {isShared ? <Users size={11} aria-hidden /> : <Lock size={11} aria-hidden />}
      {isShared ? 'Közös' : 'Privát'} · {name}
    </StatusPill>
  );
}

export function SavingsGoalCard({
  goal,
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
  const monthlyHint = savingsCalculations.goalMonthlyHint(
    goal.ledger,
    goal.goalAmount,
    goal.targetDate,
    formatHUF,
    selectedYear,
    selectedMonth,
  );
  const itemIcon = savingsItemIcon(goal.institution, 'goal', goal.currency);
  const counted = goal.count_in_savings !== false;
  const walletIsShared = goal.wallet?.isShared ?? goal.wallet?.is_shared ?? true;
  const walletName = goal.wallet?.name ?? 'Kassza';

  return (
    <article className="flex flex-col gap-4 rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:gap-2.5 max-sm:p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <IconPod icon={itemIcon.icon} tone={itemIcon.tone} />
          <div className="min-w-0 space-y-2 max-sm:space-y-1">
          <h3 className="break-words text-[15px] font-bold text-[#211D33]">{goal.institution}</h3>
          <p className="break-words text-[13px] text-[#6E6A82]">
            {goal.owner} · {goal.currency}
          </p>
          {(goal.travelPlanId ?? goal.travel_plan_id) ? (
            <Link
              href="/tools/travel"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[#5748D6] hover:underline sm:min-h-0"
            >
              <MapPinned size={12} /> Utazási terv
            </Link>
          ) : null}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="max-sm:hidden">
              <WalletBadge isShared={walletIsShared} name={walletName} />
            </span>
            <span className={counted ? 'max-sm:hidden' : undefined}>
              <StatusPill status={counted ? 'success' : 'neutral'} dot>
                {counted ? 'Számít a megtakarításba' : 'Nem számít bele'}
              </StatusPill>
            </span>
          </div>
          </div>
        </div>
        {!isReader && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="min-h-11 shrink-0 px-3 text-xs text-[#6E6A82] hover:text-[#B42332] max-sm:min-w-11 sm:min-h-7"
            aria-label={`${goal.institution} cél törlése`}
            onClick={() =>
              requestDelete({
                title: 'Cél törlése',
                message: `Biztosan törlöd a „${goal.institution}" megtakarítási célt és az összes mozgást?`,
                onConfirm: () => deleteSavingsAccount(goal.id),
              })
            }
          >
            Törlés
          </Button>
        )}
      </div>

      <div>
        <span className={`${metricLabelClassName()} max-sm:hidden`}>
          Aktuális összeg
        </span>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <p className="whitespace-nowrap text-[21px] font-extrabold leading-tight tabular-nums text-[#211D33] max-sm:text-[17px]">
            {formatHUF(saved)}
          </p>
          <span className="flex shrink-0 items-center gap-2 pb-0.5">
            <span className="whitespace-nowrap text-[13px] tabular-nums text-[#6E6A82]">/ {formatHUF(goal.goalAmount)}</span>
            <StatusPill status={progress >= 100 ? 'success' : progress >= 50 ? 'info' : 'warning'}>
              {progress >= 100 ? 'Teljesült' : `${Math.round(progress)}%`}
            </StatusPill>
          </span>
        </div>
        <div
          className="mt-3 max-sm:mt-2"
          role="progressbar"
          aria-label={`${goal.institution} haladása`}
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <ProgressBar value={saved} max={goal.goalAmount} size="md" tone="thresholds" />
        </div>
      </div>

      <div className="space-y-1 text-sm text-[#211D33] max-sm:text-[13px]">
        <p className="text-[#6E6A82]">
          Hátralévő: <span className="font-bold text-[#211D33] tabular-nums">{formatHUF(remaining)}</span>
        </p>
        {monthlyHint && <p className="leading-relaxed text-[#211D33]">{monthlyHint}</p>}
        {goal.targetDate && !monthlyHint && (
          <p className="text-[#6E6A82]">Határidő: {savingsCalculations.formatGoalDeadline(goal.targetDate)}</p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#E6E3F2] pt-3 max-sm:pt-2">
        <MiniSwitch
          checked={counted}
          onChange={(checked) => void updateSavingsAccount(goal.id, { count_in_savings: checked })}
          label={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.label}
          title={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.title}
          disabled={isReader}
        />
        <Button type="button" variant="ghost" size="xs" className="min-h-11 flex-1 px-3 text-xs sm:min-h-7 sm:flex-none" onClick={() => onOpenLedger(goal.id)} aria-label={`${goal.institution} mozgásai`}>
          <History size={12} /> Mozgások
        </Button>
      </div>
    </article>
  );
}
