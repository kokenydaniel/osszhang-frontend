'use client';

import { formatHUF } from '@/utils';
import { EmptyState } from '@/components/design';
import { SavingsSectionHeader } from './savings-section-header';
import { Landmark, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Investment } from '@/types';
import { SavingsInvestmentCard } from './savings-investment-card';

type SavingsInvestmentsSectionProps = {
  investments: Investment[];
  sumDisplayAllInvestments: number;
  getInvestmentValue: (inv: Investment) => {
    totalValue: number;
    accruedInterest: number;
    daysPassed: number;
  };
  updateInvestment: (id: number, data: Partial<Omit<Investment, 'id'>>) => Promise<void>;
  deleteInvestment: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onEditInvestment?: (inv: Investment) => void;
  isReader: boolean;
  onAddInvestment?: () => void;
};

export function SavingsInvestmentsSection({
  investments,
  sumDisplayAllInvestments,
  onAddInvestment,
  ...cardProps
}: SavingsInvestmentsSectionProps) {
  return (
    <section aria-label="Állampapírok és kincstári számlák" className="flex flex-col gap-4">
      <SavingsSectionHeader
        icon={Landmark}
        tone="success"
        title="Állampapírok és kincstári számlák"
        description={`${investments.length} aktív befektetés`}
        totalLabel={formatHUF(sumDisplayAllInvestments)}
        action={
          onAddInvestment ? (
            <Button type="button" variant="outline" size="sm" className="min-h-11 px-3 sm:min-h-9" onClick={onAddInvestment}>
              <Plus size={14} /> Befektetés
            </Button>
          ) : undefined
        }
      />
      {investments.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Nincs befektetés"
          description="Adj hozzá állampapírt vagy kincstári számlát."
          action={
            onAddInvestment ? (
              <Button type="button" className="min-h-11 px-4" onClick={onAddInvestment}>
                <Plus size={14} /> Befektetés hozzáadása
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {investments.map((inv) => (
            <SavingsInvestmentCard
              key={inv.id}
              inv={inv}
              {...cardProps}
              onEditDetails={cardProps.onEditInvestment}
            />
          ))}
        </div>
      )}
    </section>
  );
}
