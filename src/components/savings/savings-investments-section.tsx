'use client';

import { formatHUF } from '@/utils';
import { Section, EmptyState } from '@/components/design';
import { Plus, Sparkles } from 'lucide-react';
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
    <Section
      title="Állampapírok és kincstári számlák"
      description={`${investments.length} aktív befektetés · ${formatHUF(sumDisplayAllInvestments)} össz érték`}
    >
      {investments.length === 0 ? (
        <EmptyState
          icon={Sparkles}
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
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
    </Section>
  );
}
