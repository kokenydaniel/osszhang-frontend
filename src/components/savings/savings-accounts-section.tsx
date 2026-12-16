'use client';

import { Wallet } from 'lucide-react';
import { formatHUF } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
import type { SavingsAccount } from '@/types';
import { SavingsAccountCard } from './savings-account-card';
import { SavingsEmptyRow, SavingsGroupLabel, SavingsSection } from './savings-section-header';

type SavingsAccountsSectionProps = {
  personalAccounts: SavingsAccount[];
  separateOwnerAccounts: SavingsAccount[];
  separateOwner: string;
  /** Counted accounts total from the overview formula (HUF). */
  countedTotalHuf: number;
  convertToHUF: (amount: number, currency: string) => number;
  formatCurrencyAmount: (amount: number, currency: string) => string;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
  onAddAccount?: () => void;
};

export function SavingsAccountsSection({
  personalAccounts,
  separateOwnerAccounts,
  separateOwner,
  countedTotalHuf,
  onAddAccount,
  ...cardProps
}: SavingsAccountsSectionProps) {
  const allAccounts = [...personalAccounts, ...separateOwnerAccounts];
  const countedPersonal = personalAccounts.filter((acc) => acc.count_in_savings !== false);
  const countedSeparate = separateOwnerAccounts.filter(
    (acc) => acc.count_in_savings !== false,
  );
  const excluded = allAccounts.filter((acc) => acc.count_in_savings === false);
  const groupTotal = (accounts: SavingsAccount[]) =>
    accounts.reduce(
      (sum, acc) =>
        sum + cardProps.convertToHUF(savingsCalculations.computeBalance(acc), acc.currency),
      0,
    );
  const showGroupLabels =
    excluded.length > 0 || (countedPersonal.length > 0 && countedSeparate.length > 0);

  const renderGroup = (label: string, accounts: SavingsAccount[]) =>
    accounts.length > 0 ? (
      <div key={label}>
        {showGroupLabels ? (
          <SavingsGroupLabel totalLabel={formatHUF(groupTotal(accounts))}>
            {label}
          </SavingsGroupLabel>
        ) : null}
        <div>
          {accounts.map((acc) => (
            <SavingsAccountCard key={acc.id} acc={acc} {...cardProps} />
          ))}
        </div>
      </div>
    ) : null;

  return (
    <SavingsSection
      id="savings-accounts"
      icon={Wallet}
      title="Számlák és vagyon"
      description="Sor koppintásra: mozgások. A ⋮ menüben beszámítás és törlés."
      totalLabel={formatHUF(countedTotalHuf)}
      addLabel="Új számla"
      onAdd={onAddAccount}
    >
      {allAccounts.length === 0 ? (
        <SavingsEmptyRow>
          Még nincs számla vagy vagyon tétel. Adj hozzá bankszámlát, készpénzt vagy más vagyont
          a + gombbal.
        </SavingsEmptyRow>
      ) : (
        <>
          {renderGroup(separateOwner ? 'Saját és közös' : 'Beszámító', countedPersonal)}
          {separateOwner ? renderGroup(separateOwner, countedSeparate) : null}
          {renderGroup('Nem számít bele', excluded)}
        </>
      )}
    </SavingsSection>
  );
}
