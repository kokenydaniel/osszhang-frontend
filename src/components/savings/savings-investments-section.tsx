'use client';

import { Landmark } from 'lucide-react';
import { formatHUF } from '@/utils';
import type { Investment } from '@/types';
import { SavingsInvestmentCard } from './savings-investment-card';
import { SavingsEmptyRow, SavingsGroupLabel, SavingsSection } from './savings-section-header';

type SavingsInvestmentsSectionProps = {
  investments: Investment[];
  /** Counted investments total from the overview formula (HUF). */
  countedTotalHuf: number;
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
  countedTotalHuf,
  onAddInvestment,
  ...cardProps
}: SavingsInvestmentsSectionProps) {
  const byValueDesc = (a: Investment, b: Investment) =>
    cardProps.getInvestmentValue(b).totalValue - cardProps.getInvestmentValue(a).totalValue;
  const counted = investments.filter((inv) => inv.countInSavings !== false).sort(byValueDesc);
  const excluded = investments.filter((inv) => inv.countInSavings === false).sort(byValueDesc);
  const excludedTotal = excluded.reduce(
    (sum, inv) => sum + cardProps.getInvestmentValue(inv).totalValue,
    0,
  );

  const renderRows = (rows: Investment[]) =>
    rows.map((inv) => (
      <SavingsInvestmentCard
        key={inv.id}
        inv={inv}
        {...cardProps}
        onEditDetails={cardProps.onEditInvestment}
      />
    ));

  return (
    <SavingsSection
      id="savings-investments"
      icon={Landmark}
      tone="success"
      title="Befektetések"
      description="Állampapír és más befektetés egy listában, érték szerint. Sor koppintásra: részletek."
      totalLabel={formatHUF(countedTotalHuf)}
      addLabel="Új befektetés"
      onAdd={onAddInvestment}
    >
      {investments.length === 0 ? (
        <SavingsEmptyRow>
          Még nincs befektetés. Adj hozzá állampapírt vagy más befektetést a + gombbal.
        </SavingsEmptyRow>
      ) : (
        <>
          {counted.length > 0 ? (
            <div>
              {excluded.length > 0 ? <SavingsGroupLabel>Beszámító</SavingsGroupLabel> : null}
              {renderRows(counted)}
            </div>
          ) : null}
          {excluded.length > 0 ? (
            <div>
              <SavingsGroupLabel totalLabel={formatHUF(excludedTotal)}>
                Nem számít bele
              </SavingsGroupLabel>
              {renderRows(excluded)}
            </div>
          ) : null}
        </>
      )}
    </SavingsSection>
  );
}
