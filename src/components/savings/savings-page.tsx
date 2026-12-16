'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HeroCard, MetricStrip, PageHeader, SectionPanel, SegmentedBar } from '@/components/design';
import { PieChart, PiggyBank, Plus } from 'lucide-react';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useSavingsPageData } from '@/hooks/useSavingsPageData';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { canEditHousehold } from '@/utils/household-role';
import type { Investment } from '@/types';
import { NewAssetModal } from './new-asset-modal';
import { SavingsInvestmentEditModal } from './savings-investment-edit-modal';
import { SavingsAccountsSection } from './savings-accounts-section';
import { SavingsGoalsSection } from './savings-goals-section';
import { SavingsInvestmentsSection } from './savings-investments-section';
import { SavingsLedgerModal } from './savings-ledger-modal';
import { SavingsPageSkeleton } from './savings-page-skeleton';
import { SavingsTaxPanel } from './savings-tax-panel';
import { SavingsRealReturnPanel } from './savings-real-return-panel';
import { SavingsAnnualPanel } from './savings-annual-panel';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { computeSavingsHeroTotal } from '@/calculations/savings-insights';
import { formatHUF } from '@/utils';

type AssetKind = 'account' | 'goal' | 'investment';

export function SavingsPage() {
  const data = useSavingsPageData();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const { pending: assetSaving, run: runAssetSave } = useAsyncAction();

  const [newAssetOpen, setNewAssetOpen] = useState(false);
  const [newAssetKind, setNewAssetKind] = useState<AssetKind>('account');
  const [ledgerAccountId, setLedgerAccountId] = useState<number | null>(null);
  const [editingInvestment, setEditingInvestment] = useState<Investment | null>(null);

  const ledgerAccount = ledgerAccountId !== null ? data.getAccountById(ledgerAccountId) : null;
  const heroTotal = useMemo(
    () =>
      computeSavingsHeroTotal({
        accounts: data.savings,
        investments: data.investments,
        exchangeRates,
      }),
    [data.savings, data.investments, exchangeRates],
  );
  const pageReady = data.activeWalletId !== null && !data.loading;

  const openNewAsset = (kind: AssetKind = 'account') => {
    if (!canEditHousehold(data.user)) return;
    setNewAssetKind(kind);
    setNewAssetOpen(true);
  };

  const accountCardProps = {
    convertToHUF: data.convertToHUF,
    formatCurrencyAmount: data.formatCurrencyAmount,
    updateSavingsAccount: data.updateSavingsAccount,
    deleteSavingsAccount: async (id: number) => {
      try {
        await data.deleteSavingsAccount(id);
        addNotification('Számla törölve.', 'success');
      } catch {
        addNotification('A törlés nem sikerült.', 'error');
      }
    },
    requestDelete,
    onOpenLedger: setLedgerAccountId,
    isReader: data.isReader,
  };

  const goalCardProps = {
    updateSavingsAccount: data.updateSavingsAccount,
    deleteSavingsAccount: accountCardProps.deleteSavingsAccount,
    requestDelete,
    onOpenLedger: setLedgerAccountId,
    isReader: data.isReader,
    selectedMonth: data.selectedMonth,
    selectedYear: data.selectedYear,
  };

  const investmentCardProps = {
    getInvestmentValue: data.getInvestmentValue,
    updateInvestment: data.updateInvestment,
    deleteInvestment: async (id: number) => {
      try {
        await data.deleteInvestment(id);
        addNotification('Befektetés törölve.', 'success');
      } catch {
        addNotification('A törlés nem sikerült.', 'error');
      }
    },
    requestDelete,
    onEditInvestment: (inv: Investment) => setEditingInvestment(inv),
    isReader: data.isReader,
  };

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 pb-24 max-lg:px-0.5 max-sm:gap-3 lg:pb-0">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek' }, { label: 'Megtakarítások' }, { label: 'Széf' }]}
        title="Megtakarítások"
        description="Adóoptimalizálás, reálhozam, éves kiadások félretétele — számlák, megtakarítási célok és vagyon, kasszánként."
        meta={<WalletSwitcher />}
        actions={
          !data.isReader ? (
            <Button size="sm" className="min-h-11 w-full px-4 sm:min-h-8 sm:w-auto" onClick={() => openNewAsset()}>
              <Plus size={13} /> Új
            </Button>
          ) : undefined
        }
      />

      {!pageReady ? (
        <SavingsPageSkeleton />
      ) : (
        <>
          {/* Design: hero grid 1.4fr/1fr, solid deep-blue hero + composition */}
          <div className="grid items-start gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <HeroCard
              label="Megtakarítás összesen"
              value={formatHUF(heroTotal.totalHuf)}
              icon={PiggyBank}
              className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
              hint="Beszámító számlák + beszámító célok + beszámító befektetések, forintra számolva"
              note={
                heroTotal.excludedCount > 0 || heroTotal.missingFxCurrencies.length > 0 ? (
                  <>
                    {heroTotal.excludedCount > 0
                      ? `A „nem számít bele” ${heroTotal.excludedCount} tétel (${formatHUF(heroTotal.excludedHuf)}) kimarad — így a vállalkozás pénze is, hacsak nincs beszámítva. `
                      : null}
                    {heroTotal.missingFxCurrencies.length > 0
                      ? `Árfolyam hiányában kimaradt: ${heroTotal.missingFxCurrencies.join(', ')}.`
                      : null}
                  </>
                ) : undefined
              }
              stats={[
                {
                  label: 'Számlák',
                  value: formatHUF(heroTotal.accountsHuf),
                  hint: `${heroTotal.countedAccountCount} beszámító számla`,
                },
                {
                  label: 'Célok',
                  value: formatHUF(heroTotal.goalsHuf),
                  hint: `${heroTotal.countedGoalCount} beszámító cél`,
                },
                {
                  label: 'Befektetések',
                  value: formatHUF(heroTotal.investmentsHuf),
                  hint: `${heroTotal.countedInvestmentCount} beszámító befektetés`,
                },
              ]}
            />
            <SectionPanel
              className="max-sm:hidden"
              title="Összetétel"
              description="A beszámító tételek megoszlása"
              icon={PieChart}
            >
              {heroTotal.totalHuf > 0 ? (
                <SegmentedBar
                  ariaLabel="A megtakarítás összetétele"
                  segments={[
                    {
                      label: 'Számlák',
                      value: Math.max(0, heroTotal.accountsHuf),
                      valueLabel: formatHUF(heroTotal.accountsHuf),
                    },
                    {
                      label: 'Célok',
                      value: Math.max(0, heroTotal.goalsHuf),
                      valueLabel: formatHUF(heroTotal.goalsHuf),
                    },
                    {
                      label: 'Befektetések',
                      value: Math.max(0, heroTotal.investmentsHuf),
                      valueLabel: formatHUF(heroTotal.investmentsHuf),
                    },
                  ]}
                />
              ) : (
                <p className="text-[13px] text-[#5A6B84]">
                  Még nincs beszámító tétel — amint rögzítesz számlát, célt vagy befektetést,
                  itt jelenik meg a megoszlás.
                </p>
              )}
            </SectionPanel>
          </div>

          <div className="max-sm:[&_article:nth-child(n+3)]:hidden max-sm:[&_article>div:nth-child(3)]:hidden">
            <MetricStrip
              items={data.savingsMetrics}
              columns={4}
              variant="separated"
              gridClassName="grid-cols-2 lg:grid-cols-4"
            />
            {data.investments.length > 0 &&
            data.savingsMetrics.some((m) => m.label === 'Befektetési arány' && m.value === '0%') ? (
              <p className="mt-3 flex items-start gap-3 rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] p-4 text-[13px] leading-relaxed text-[#13233B] max-sm:mt-2 max-sm:p-3 max-sm:text-xs">
                A befektetési arány azért 0%, mert csak az összesítőbe számító befektetések
                számítanak bele. A kártyákon kikapcsolt („nem számít az összesítőbe”) tételek
                kimaradnak az arányból is — az egyenlegük a kártyán ettől még látható.
              </p>
            ) : null}
          </div>

          {/* Design: grid 1.65fr/1fr, main left, insight sidebar right */}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-6 max-sm:gap-4">
              <SavingsAccountsSection
                personalAccounts={data.personalAccounts}
                wifeAccounts={data.wifeAccounts}
                separateOwner={data.separateOwner}
                sumDisplayPersonalAccounts={data.sumDisplayPersonalAccounts}
                sumDisplayWifeAccounts={data.sumDisplayWifeAccounts}
                onAddAccount={data.isReader ? undefined : () => openNewAsset('account')}
                {...accountCardProps}
              />
              <SavingsGoalsSection
                goals={data.goals}
                sumDisplayGoals={data.sumDisplayGoals}
                onAddGoal={data.isReader ? undefined : () => openNewAsset('goal')}
                {...goalCardProps}
              />
              <SavingsInvestmentsSection
                investments={data.investments}
                sumDisplayAllInvestments={data.sumDisplayAllInvestments}
                onAddInvestment={data.isReader ? undefined : () => openNewAsset('investment')}
                {...investmentCardProps}
              />
            </div>
            <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[72px]">
              <SavingsTaxPanel
                accounts={data.savings}
                exchangeRates={exchangeRates}
                isReader={data.isReader}
                onChanged={data.refresh}
              />
              <SavingsRealReturnPanel investments={data.investments} />
            </aside>
          </div>

          <SavingsAnnualPanel
            accounts={data.savings}
            exchangeRates={exchangeRates}
            year={data.selectedYear}
          />
        </>
      )}

      <SavingsInvestmentEditModal
        investment={editingInvestment}
        savingsSettings={data.savingsSettings}
        onClose={() => setEditingInvestment(null)}
        saving={assetSaving}
        onSave={async (id, payload) => {
          await runAssetSave(async () => {
            await data.updateInvestment(id, payload);
            addNotification('Befektetés frissítve.', 'success');
            setEditingInvestment(null);
          });
        }}
      />

      <NewAssetModal
        isOpen={newAssetOpen}
        onClose={() => setNewAssetOpen(false)}
        initialKind={newAssetKind}
        savingsSettings={data.savingsSettings}
        saving={assetSaving}
        onAddSavingsAccount={async (payload) => {
          await runAssetSave(async () => {
            await data.addSavingsAccount({ ...payload, walletId: data.activeWalletId });
            addNotification(payload.type === 'goal' ? 'Cél létrehozva.' : 'Számla létrehozva.', 'success');
          });
        }}
        onAddInvestment={async (inv) => {
          await runAssetSave(async () => {
            await data.addInvestment(inv);
            addNotification('Befektetés létrehozva.', 'success');
          });
        }}
      />

      <SavingsLedgerModal
        open={ledgerAccountId !== null}
        account={ledgerAccount}
        isReader={data.isReader}
        formatCurrencyAmount={data.formatCurrencyAmount}
        onClose={() => setLedgerAccountId(null)}
        onSave={async (savingsId, entry, editingId) => {
          try {
            await data.saveLedgerEntry(savingsId, entry, editingId);
            addNotification(editingId ? 'Mozgás frissítve.' : 'Mozgás rögzítve.', 'success');
          } catch {
            addNotification('A mentés nem sikerült.', 'error');
            throw new Error();
          }
        }}
        onDeleteEntry={async (savingsId, entryId) => {
          try {
            await data.deleteLedgerEntry(savingsId, entryId);
            addNotification('Mozgás törölve.', 'success');
          } catch {
            addNotification('A törlés nem sikerült.', 'error');
          }
        }}
        requestDelete={requestDelete}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
