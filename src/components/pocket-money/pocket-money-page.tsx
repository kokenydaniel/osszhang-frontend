'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChartPie, PiggyBank, Plus, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  PageHeader,
  HeroCard,
  MetricStrip,
  ModulePageSkeleton,
  SectionPanel,
  ProgressBar,
} from '@/components/design';
import { usePocketMoneyStore } from '@/stores/pocketMoneyStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { useEnsureExchangeRates } from '@/hooks/useEnsureExchangeRates';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { pocketMoneyClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import {
  pocketMoneyCalculations,
  pocketMoneyMemberKey,
  POCKET_MONEY_ENTRY_HINTS,
} from '@/calculations/pocket-money';
import { mergeRosterWithEntryMembers, resolvePocketMoneySettings } from '@/settings/pocket-money';
import {
  persistPocketMoneyRoster,
  persistPocketMoneySettings,
  removeRosterMember,
  upsertRosterMember,
} from '@/lib/pocket-money-roster';
import { isHouseholdReader, canEditHousehold } from '@/utils/household-role';
import { LoadableStatus } from '@/utils/loadable-status';
import { formatMonthYear } from '@/utils';
import type { PocketMoneyDisplayMember, PocketMoneyEntry, PocketMoneyRosterMember } from '@/types/pocket-money';
import { PocketMoneyMembersPanel } from './pocket-money-members-panel';
import { PocketMoneySpendingAccordion } from './pocket-money-spending-accordion';
import { PocketMoneyInterestPanel } from './pocket-money-interest-panel';
import { PocketMoneyTable } from './pocket-money-table';
import { DisclosureRows, DisclosureSection } from './pocket-money-disclosure';
import { PocketMoneyEntryModal } from './pocket-money-entry-modal';
import {
  PocketMoneyMemberModal,
  type PocketMoneyMemberModalMode,
} from './pocket-money-member-modal';

function defaultEntryDate(year: number, month: number): string {
  const d = new Date(year, month - 1, 1);
  const today = new Date();
  if (d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()) {
    return today.toISOString().slice(0, 10);
  }
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

export function PocketMoneyPage() {
  const user = useAuthStore((s) => s.user);
  const { selectedYear, selectedMonth } = usePeriodStore();
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  useEnsureExchangeRates();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const entries = usePocketMoneyStore((s) => s.entries);
  const members = usePocketMoneyStore((s) => s.members);
  const status = usePocketMoneyStore((s) => s.status);
  const loadedPeriod = usePocketMoneyStore((s) => s.loadedPeriod);

  const [entryModal, setEntryModal] = useState<PocketMoneyEntry | 'create' | null>(null);
  const [applyingInterest, setApplyingInterest] = useState(false);
  const [memberModal, setMemberModal] = useState<PocketMoneyMemberModalMode | null>(null);
  const [selectedMemberKey, setSelectedMemberKey] = useState<string | null>(null);

  const settings = useMemo(() => resolvePocketMoneySettings(user?.household), [user?.household]);
  const roster = useMemo(
    () => mergeRosterWithEntryMembers(settings.members, entries, settings.hidden_member_keys),
    [settings.members, settings.hidden_member_keys, entries],
  );
  const isReader = isHouseholdReader(user);
  const canEdit = canEditHousehold(user);
  const periodLabel = formatMonthYear(selectedMonth, selectedYear);
  const householdUsers = user?.household?.users ?? [];

  useEffect(() => {
    void usePocketMoneyStore.getState().fetch(selectedYear, selectedMonth);
  }, [selectedYear, selectedMonth]);

  const displayMembers = useMemo(() => {
    const hidden = new Set(settings.hidden_member_keys);
    return pocketMoneyCalculations
      .mergeDisplayMembers(roster, members, settings.default_currency)
      .filter((m) => !hidden.has(m.memberKey));
  }, [roster, members, settings.default_currency, settings.hidden_member_keys]);

  const filteredEntries = useMemo(() => {
    if (!selectedMemberKey) return entries;
    return entries.filter(
      (e) => pocketMoneyMemberKey(e.memberUserId, e.memberLabel) === selectedMemberKey,
    );
  }, [entries, selectedMemberKey]);

  const selectedRosterId = useMemo(() => {
    if (!selectedMemberKey) return null;
    const row = roster.find(
      (m) => pocketMoneyMemberKey(m.memberUserId, m.label) === selectedMemberKey,
    );
    return row?.id ?? null;
  }, [roster, selectedMemberKey]);

  const summary = useMemo(
    () =>
      pocketMoneyCalculations.buildSummaryMetrics(
        entries,
        members,
        settings.default_currency,
        exchangeRates,
      ),
    [entries, members, settings.default_currency, exchangeRates],
  );

  const metrics = useMemo(
    () => pocketMoneyCalculations.buildMetricStrip(summary, settings.default_currency),
    [summary, settings.default_currency],
  );

  const insights = useMemo(
    () => pocketMoneyCalculations.buildInsights(displayMembers, summary),
    [displayMembers, summary],
  );

  const handleSaveMember = useCallback(
    async (member: PocketMoneyRosterMember, mode: 'create' | 'update') => {
      const saveMode = member.id.startsWith('legacy-') ? 'create' : mode;
      const memberKey = pocketMoneyMemberKey(member.memberUserId, member.label);
      const nextMembers = upsertRosterMember(settings.members, member, saveMode);
      const hidden_member_keys = settings.hidden_member_keys.filter((k) => k !== memberKey);
      const ok = await persistPocketMoneySettings({ ...settings, members: nextMembers, hidden_member_keys });
      if (!ok) throw new Error('save failed');
      addNotification(saveMode === 'create' ? 'Gyerek hozzáadva.' : 'Gyerek frissítve.', 'success');
    },
    [addNotification, settings],
  );

  const handleDeleteMember = useCallback(
    async (member: PocketMoneyRosterMember) => {
      const memberKey = pocketMoneyMemberKey(member.memberUserId, member.label);
      const nextMembers = removeRosterMember(settings.members, member);
      const hidden_member_keys = [...new Set([...settings.hidden_member_keys, memberKey])];
      const ok = await persistPocketMoneySettings({ ...settings, members: nextMembers, hidden_member_keys });
      if (!ok) throw new Error('delete failed');
      if (selectedMemberKey === memberKey) {
        setSelectedMemberKey(null);
      }
      addNotification('Gyerek törölve a névsorból.', 'success');
    },
    [addNotification, selectedMemberKey, settings],
  );

  const openEditMember = useCallback(
    (display: PocketMoneyDisplayMember) => {
      const member = roster.find(
        (m) => pocketMoneyMemberKey(m.memberUserId, m.label) === display.memberKey,
      );
      if (member) setMemberModal({ mode: 'edit', member });
    },
    [roster],
  );

  const confirmDeleteMember = useCallback(
    (display: PocketMoneyDisplayMember) => {
      const rosterMember = roster.find((m) => pocketMoneyMemberKey(m.memberUserId, m.label) === display.memberKey);
      const member: PocketMoneyRosterMember = rosterMember ?? {
        id: display.rosterId ?? `legacy-${display.memberKey}`,
        label: display.memberLabel,
        memberUserId: display.memberUserId,
        icon: display.icon,
        stickerColor: display.stickerColor,
        iconColor: display.iconColor,
      };

      requestDelete({
        title: 'Gyerek törlése',
        message: `Biztosan törlöd „${display.memberLabel}" gyereket a névsorból? A korábbi tételek megmaradnak.`,
        confirmText: 'Törlés',
        onConfirm: async () => {
          try {
            await handleDeleteMember(member);
          } catch {
            addNotification('A törlés nem sikerült.', 'error');
          }
        },
      });
    },
    [addNotification, handleDeleteMember, requestDelete, roster],
  );

  const handleSaved = useCallback(
    (saved: PocketMoneyEntry, mode: 'create' | 'update') => {
      usePocketMoneyStore.getState().upsertEntry(saved);
      addNotification(mode === 'create' ? 'Tétel hozzáadva.' : 'Tétel frissítve.', 'success');
      void usePocketMoneyStore.getState().refreshSilent(selectedYear, selectedMonth);
    },
    [addNotification, selectedMonth, selectedYear],
  );

  const handleApplyInterest = useCallback(async () => {
    setApplyingInterest(true);
    try {
      const res = await pocketMoneyClient.applyInterest(selectedYear, selectedMonth);
      if (!res || res[0] !== StatusCodes.Http200) {
        addNotification('A kamat rögzítése nem sikerült.', 'error');
        return;
      }
      const data = res[1] as { applied?: number };
      addNotification(
        data.applied ? `Kamat rögzítve (${data.applied} gyerek).` : 'Nincs rögzíthető kamat ebben a hónapban.',
        data.applied ? 'success' : 'info',
      );
      void usePocketMoneyStore.getState().refreshSilent(selectedYear, selectedMonth);
    } finally {
      setApplyingInterest(false);
    }
  }, [addNotification, selectedMonth, selectedYear]);

  const handleDelete = useCallback(
    async (id: number) => {
      const res = await pocketMoneyClient.delete(id);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        addNotification('A törlés nem sikerült.', 'error');
        return;
      }
      usePocketMoneyStore.getState().removeEntry(id);
      addNotification('Tétel törölve.', 'success');
      void usePocketMoneyStore.getState().refreshSilent(selectedYear, selectedMonth);
    },
    [addNotification, selectedMonth, selectedYear],
  );

  const isInitialLoad = status === LoadableStatus.Loading && loadedPeriod === null;
  const modalEntry = entryModal && entryModal !== 'create' ? entryModal : null;
  if (isInitialLoad) {
    return <ModulePageSkeleton />;
  }

  const fmt = (amount: number) =>
    pocketMoneyCalculations.formatAmount(amount, settings.default_currency);

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[{ label: 'Család' }, { label: 'Zsebpénz' }]}
        title="Zsebpénz"
        description={`${periodLabel} — az egyenleg hónapról hónapra halmozódik; a mozgások listája csak erre a hónapra szól.`}
        actions={
          canEdit ? (
            <Button
              type="button"
              onClick={() => {
                if (roster.length === 0) {
                  setMemberModal({ mode: 'create' });
                  addNotification('Először add hozzá a gyereket.', 'info');
                  return;
                }
                setEntryModal('create');
              }}
            >
              <Plus size={14} />
              Új tétel
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <HeroCard
          className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
          label="Zsebpénz egyenleg összesen"
          icon={PiggyBank}
          value={fmt(summary.balance)}
          hint={`${periodLabel} · az egyenleg hónapról hónapra halmozódik, különböző pénznemű tételek forintra váltva, élő árfolyamon.`}
          stats={[
            ...[...insights.perChild].sort((a, b) => Number(a.balance < 0 ? 0 : 1) - Number(b.balance < 0 ? 0 : 1)).slice(0, 3).map((child) => ({
              label: child.memberLabel,
              value: fmt(child.balance),
              hint: `a teljes egyenleg ${Math.round(child.share)}%-a`,
            })),
            {
              label: 'Gyerekek',
              value: String(displayMembers.length),
              hint:
                insights.negativeCount > 0
                  ? `${insights.negativeCount} negatív egyenleggel`
                  : 'senki nincs mínuszban',
            },
          ]}
        >
          <div className="mb-1.5 mt-3 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:mt-2 max-sm:h-1.5">
            <i className="block h-full rounded-full bg-white" style={{ width: `${insights.spendingShare}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2.5 text-[13px] max-sm:text-xs">
            <span>Ebben a hónapban elköltve: {fmt(summary.expense)}</span>
            <span>
              {Math.round(insights.spendingShare)}% · kiosztva {fmt(summary.allowance)}
            </span>
          </div>
        </HeroCard>

        <DisclosureSection
          id="monthly-picture"
          title={`Havi kép · ${periodLabel}`}
          description="A tárgyhavi mozgásokból és a halmozott egyenlegekből."
          icon={ChartPie}
          statusLabel={insights.negativeCount > 0 ? `${insights.negativeCount} mínuszban` : 'Rendben'}
          statusTone={insights.negativeCount > 0 ? 'danger' : 'success'}
          summary={fmt(insights.monthNet)}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ProgressBar value={insights.spendingShare} max={100} size="md" tone="thresholds" />
            <DisclosureRows
              rows={[
                {
                  label: 'Havi egyenlegváltozás',
                  value: fmt(insights.monthNet),
                  hint: 'kiosztás + korrekció − költés',
                  emphasis: true,
                },
                {
                  label: 'Költési arány',
                  value: `${Math.round(insights.spendingShare)}%`,
                  hint: `${fmt(summary.expense)} / ${fmt(summary.allowance)}`,
                },
                ...insights.perChild.map((child) => ({
                  label: child.memberLabel,
                  value: fmt(child.balance),
                  hint: `egyenleg · a teljes ${Math.round(child.share)}%-a`,
                })),
              ]}
            />
            <p className="text-[13px] text-[#5A6B84]">
              A kamat (ha be van kapcsolva) a modul beállításokban állítható, majd hónap végén rögzíthető.
            </p>
          </div>
        </DisclosureSection>
      </div>

      <DisclosureSection id="types-explained" title="Típusok és összegek" icon={Info} statusLabel="Magyarázat" statusTone="info" className="max-sm:hidden">
        <p className="mb-2 text-sm text-[#5A6B84]">
          Különböző pénznemű tételek (pl. HUF + EUR) együttes egyenlege forintra váltva jelenik meg, a költségvetéshez
          hasonló élő árfolyamon.
        </p>
        <ul className="list-disc space-y-1 pl-4 text-sm">
          <li>
            <strong>Kiosztás</strong> — {POCKET_MONEY_ENTRY_HINTS.allowance}
          </li>
          <li>
            <strong>Költés</strong> — {POCKET_MONEY_ENTRY_HINTS.expense}
          </li>
          <li>
            <strong>Korrekció</strong> — {POCKET_MONEY_ENTRY_HINTS.adjustment}
          </li>
        </ul>
        <p className="mt-3 text-sm text-[#5A6B84]">
          Az egyenleg hónapról hónapra gyűlik; a kamat (ha be van kapcsolva) a modul beállításokban állítható, majd hónap végén
          rögzíthető.
        </p>
      </DisclosureSection>

      <div className="max-sm:hidden"><MetricStrip items={metrics} columns={4} variant="separated" gridClassName="grid-cols-2 md:grid-cols-4" /></div>

      <PocketMoneyMembersPanel
        members={displayMembers}
        selectedMemberKey={selectedMemberKey}
        onSelectMember={setSelectedMemberKey}
        canEdit={canEdit}
        onAddMember={canEdit ? () => setMemberModal({ mode: 'create' }) : undefined}
        onEditMember={canEdit ? openEditMember : undefined}
        onDeleteMember={canEdit ? confirmDeleteMember : undefined}
      />

      {selectedMemberKey ? (
        <PocketMoneySpendingAccordion
          memberLabel={
            displayMembers.find((m) => m.memberKey === selectedMemberKey)?.memberLabel ?? 'Kiválasztott gyerek'
          }
          entries={filteredEntries}
          exchangeRates={exchangeRates}
          onAdd={canEdit ? () => setEntryModal('create') : undefined}
        />
      ) : null}

      <PocketMoneyInterestPanel
        periodLabel={periodLabel}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        settings={settings}
        members={displayMembers}
        canEdit={canEdit}
        applying={applyingInterest}
        onApply={() => void handleApplyInterest()}
      />

      <SectionPanel
        className="max-sm:p-3"
        title="Mozgások"
        description={`${periodLabel} · ${filteredEntries.length} tétel${selectedMemberKey ? ' (szűrve)' : ''} · dátum szerint, legújabb elöl`}
        icon={ArrowLeftRight}
        tone="primary"
      >
        <PocketMoneyTable
          entries={filteredEntries}
          roster={roster}
          exchangeRates={exchangeRates}
          isReader={isReader}
          onEdit={(e) => setEntryModal(e)}
          onDelete={handleDelete}
          requestDelete={requestDelete}
        />
      </SectionPanel>

      <PocketMoneyEntryModal
        open={entryModal !== null}
        entry={modalEntry}
        defaultDate={defaultEntryDate(selectedYear, selectedMonth)}
        preselectedRosterMemberId={entryModal === 'create' ? selectedRosterId : null}
        onClose={() => setEntryModal(null)}
        onSaved={handleSaved}
        onAddMember={canEdit ? () => setMemberModal({ mode: 'create' }) : undefined}
      />

      <PocketMoneyMemberModal
        open={memberModal !== null}
        state={memberModal}
        householdUsers={householdUsers}
        onClose={() => setMemberModal(null)}
        onSave={handleSaveMember}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
