'use client';

import { formatHUF } from '@/utils';
import { EmptyState } from '@/components/design';
import { SavingsSectionHeader } from './savings-section-header';
import { Plus, UserRound, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SavingsAccount } from '@/types';
import { SavingsAccountCard } from './savings-account-card';

type SavingsAccountsSectionProps = {
  personalAccounts: SavingsAccount[];
  wifeAccounts: SavingsAccount[];
  separateOwner: string;
  sumDisplayPersonalAccounts: number;
  sumDisplayWifeAccounts: number;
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
  wifeAccounts,
  separateOwner,
  sumDisplayPersonalAccounts,
  sumDisplayWifeAccounts,
  onAddAccount,
  ...cardProps
}: SavingsAccountsSectionProps) {
  const addButton = onAddAccount ? (
    <Button type="button" variant="outline" size="sm" className="min-h-11 px-3 sm:min-h-9" onClick={onAddAccount}>
      <Plus size={14} /> Számla
    </Button>
  ) : undefined;

  return (
    <>
      <section aria-label="Számlák és vagyon" className="flex flex-col gap-4">
        <SavingsSectionHeader
          icon={Wallet}
          title="Számlák és vagyon"
          description={`${personalAccounts.length} aktív számla`}
          totalLabel={formatHUF(sumDisplayPersonalAccounts)}
          action={addButton}
        />
        {personalAccounts.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="Nincs számla vagy vagyon tétel"
            description="Adj hozzá egy bankszámlát, Revolutot vagy készpénzt."
            action={
              onAddAccount ? (
                <Button type="button" className="min-h-11 px-4" onClick={onAddAccount}>
                  <Plus size={14} /> Számla hozzáadása
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {personalAccounts.map((acc) => (
              <SavingsAccountCard
                key={acc.id}
                acc={acc}
                accent="primary"
                isDuplicateName={
                  personalAccounts.filter((a) => a.institution === acc.institution).length > 1
                }
                {...cardProps}
              />
            ))}
          </div>
        )}
      </section>

      {separateOwner && wifeAccounts.length > 0 ? (
        <section aria-label={`${separateOwner} számlák`} className="flex flex-col gap-4">
          <SavingsSectionHeader
            icon={UserRound}
            tone="info"
            title={`${separateOwner} számlák`}
            description={`${wifeAccounts.length} aktív számla`}
            totalLabel={formatHUF(sumDisplayWifeAccounts)}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {wifeAccounts.map((acc) => (
              <SavingsAccountCard
                key={acc.id}
                acc={acc}
                accent="rose"
                isDuplicateName={wifeAccounts.filter((a) => a.institution === acc.institution).length > 1}
                {...cardProps}
              />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
