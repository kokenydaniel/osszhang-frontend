'use client';

import { formatHUF } from '@/utils';
import { EmptyState } from '@/components/design';
import { SavingsSectionHeader } from './savings-section-header';
import { Plus, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SavingsAccount } from '@/types';
import { SavingsGoalCard } from './savings-goal-card';

type SavingsGoalsSectionProps = {
  goals: SavingsAccount[];
  sumDisplayGoals: number;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
  selectedMonth: number;
  selectedYear: number;
  onAddGoal?: () => void;
};

export function SavingsGoalsSection({ goals, sumDisplayGoals, onAddGoal, ...cardProps }: SavingsGoalsSectionProps) {
  return (
    <section aria-label="Megtakarítási célok" className="flex flex-col gap-4">
      <SavingsSectionHeader
        icon={Target}
        title="Megtakarítási célok"
        description={`${goals.length} aktív cél`}
        totalLabel={formatHUF(sumDisplayGoals)}
        action={
          onAddGoal ? (
            <Button type="button" variant="outline" size="sm" className="min-h-11 px-3 sm:min-h-9" onClick={onAddGoal}>
              <Plus size={14} /> Cél
            </Button>
          ) : undefined
        }
      />
      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Még nincs megtakarítási cél"
          description="Tűzz ki egy célt — például utazásra vagy vésztartalékra — és kövesd a haladást."
          action={
            onAddGoal ? (
              <Button type="button" className="min-h-11 px-4" onClick={onAddGoal}>
                <Plus size={14} /> Cél hozzáadása
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {goals.map((goal) => (
            <SavingsGoalCard key={goal.id} goal={goal} {...cardProps} />
          ))}
        </div>
      )}
    </section>
  );
}
