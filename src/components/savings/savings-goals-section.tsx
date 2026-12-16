'use client';

import { Target } from 'lucide-react';
import { formatHUF } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
import type { SavingsAccount } from '@/types';
import { SavingsGoalCard } from './savings-goal-card';
import { SavingsEmptyRow, SavingsGroupLabel, SavingsSection } from './savings-section-header';

type SavingsGoalsSectionProps = {
  goals: SavingsAccount[];
  inflationPercent: number;
  /** Counted goals total from the overview formula (HUF). */
  countedTotalHuf: number;
  convertToHUF: (amount: number, currency: string) => number;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
  selectedMonth: number;
  selectedYear: number;
  onAddGoal?: () => void;
};

export function SavingsGoalsSection({
  goals,
  inflationPercent,
  countedTotalHuf,
  convertToHUF,
  onAddGoal,
  ...cardProps
}: SavingsGoalsSectionProps) {
  const counted = goals.filter((goal) => goal.count_in_savings !== false);
  const excluded = goals.filter((goal) => goal.count_in_savings === false);
  const excludedTotal = excluded.reduce(
    (sum, goal) =>
      sum + convertToHUF(savingsCalculations.computeBalance(goal), goal.currency),
    0,
  );

  return (
    <SavingsSection
      id="savings-goals"
      icon={Target}
      title="Célok"
      description="Haladás, hátralévő és havi szükséges egy sorban. Sor koppintásra: mozgások."
      totalLabel={formatHUF(countedTotalHuf)}
      addLabel="Új cél"
      onAdd={onAddGoal}
    >
      {goals.length === 0 ? (
        <SavingsEmptyRow>
          Még nincs megtakarítási cél. Tűzz ki egyet a + gombbal — például vésztartalékra — és
          kövesd a haladást.
        </SavingsEmptyRow>
      ) : (
        <>
          {counted.length > 0 ? (
            <div>
              {excluded.length > 0 ? <SavingsGroupLabel>Beszámító</SavingsGroupLabel> : null}
              {counted.map((goal) => (
                <SavingsGoalCard key={goal.id} goal={goal} inflationPercent={inflationPercent} {...cardProps} />
              ))}
            </div>
          ) : null}
          {excluded.length > 0 ? (
            <div>
              <SavingsGroupLabel totalLabel={formatHUF(excludedTotal)}>
                Nem számít bele
              </SavingsGroupLabel>
              {excluded.map((goal) => (
                <SavingsGoalCard key={goal.id} goal={goal} inflationPercent={inflationPercent} {...cardProps} />
              ))}
            </div>
          ) : null}
        </>
      )}
    </SavingsSection>
  );
}
