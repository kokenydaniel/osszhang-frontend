'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChartPie, HandCoins, Plus, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  PageHeader,
  HeroCard,
  MetricStrip,
  ModulePageSkeleton,
  ProgressBar,
  EmptyState,
} from '@/components/design';
import { formatDate } from '@/utils/dates';
import { useReceivablesStore } from '@/stores/receivablesStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { receivablesClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { receivablesCalculations } from '@/calculations/receivables';
import { isHouseholdReader, canEditHousehold } from '@/utils/household-role';
import { useAuthStore } from '@/stores/useAuthStore';
import { LoadableStatus } from '@/utils/loadable-status';
import type { ReceivableContact, ReceivableEntry } from '@/types/receivables';
import type { ReceivableEntryType } from '@/config/receivables';
import { ReceivableContactModal } from './receivable-contact-modal';
import { ReceivableEntryModal } from './receivable-entry-modal';
import { ReceivableContactPanel } from './receivable-contact-panel';
import { DisclosureRows, DisclosureSection } from './receivables-disclosure';

export function ReceivablesPage() {
  const user = useAuthStore((s) => s.user);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  const contacts = useReceivablesStore((s) => s.contacts);
  const summary = useReceivablesStore((s) => s.summary);
  const status = useReceivablesStore((s) => s.status);

  const [contactModal, setContactModal] = useState<ReceivableContact | 'create' | null>(null);
  const [entryModal, setEntryModal] = useState<{
    contact: ReceivableContact;
    entry: ReceivableEntry | null;
    defaultType: ReceivableEntryType;
  } | null>(null);

  const isReader = isHouseholdReader(user);
  const canEdit = canEditHousehold(user);

  useEffect(() => {
    void useReceivablesStore.getState().fetch(true);
  }, []);

  const sortedContacts = useMemo(() => receivablesCalculations.sortContacts(contacts), [contacts]);
  const metrics = useMemo(() => receivablesCalculations.buildMetricStrip(summary), [summary]);
  const insights = useMemo(
    () => receivablesCalculations.buildInsights(contacts, summary),
    [contacts, summary],
  );

  const refresh = useCallback(async () => {
    await useReceivablesStore.getState().fetch(true);
  }, []);

  const handleContactSaved = useCallback(
    async (contact: ReceivableContact, mode: 'create' | 'update') => {
      useReceivablesStore.getState().upsertContact(contact);
      addNotification(mode === 'create' ? 'Személy hozzáadva.' : 'Személy frissítve.', 'success');
      await refresh();
    },
    [addNotification, refresh],
  );

  const handleEntrySaved = useCallback(
    async (contact: ReceivableContact) => {
      useReceivablesStore.getState().upsertContact(contact);
      addNotification('Tétel mentve.', 'success');
      await refresh();
    },
    [addNotification, refresh],
  );

  const handleDeleteContact = useCallback(
    (contact: ReceivableContact) => {
      requestDelete({
        title: 'Személy törlése',
        message: `Biztosan törlöd „${contact.name}” összes tételével együtt?`,
        onConfirm: async () => {
          const res = await receivablesClient.deleteContact(contact.id);
          if (!res || res[0] !== StatusCodes.Http200) {
            addNotification('A törlés nem sikerült.', 'error');
            return;
          }
          useReceivablesStore.getState().removeContact(contact.id);
          addNotification('Személy törölve.', 'success');
          await refresh();
        },
      });
    },
    [requestDelete, addNotification, refresh],
  );

  const handleDeleteEntry = useCallback(
    (contact: ReceivableContact, entry: ReceivableEntry) => {
      requestDelete({
        title: 'Tétel törlése',
        message: 'Biztosan törlöd ezt a mozgást?',
        onConfirm: async () => {
          const res = await receivablesClient.deleteEntry(entry.id);
          if (!res || res[0] !== StatusCodes.Http200) {
            addNotification('A törlés nem sikerült.', 'error');
            return;
          }
          if (res[1]) useReceivablesStore.getState().upsertContact(res[1]);
          addNotification('Tétel törölve.', 'success');
          await refresh();
        },
      });
    },
    [requestDelete, addNotification, refresh],
  );

  if (status === LoadableStatus.Loading && contacts.length === 0) {
    return <ModulePageSkeleton />;
  }

  const contactModalEntity = contactModal && contactModal !== 'create' ? contactModal : null;

  const fmt = (amount: number) => receivablesCalculations.formatMoney(amount, 'HUF');

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek' }, { label: 'Kintlévőség' }]}
        title="Kintlévőség"
        description="Kinek adtál pénzt, mennyi van még nála, és miből adtad — kölcsön, közös vásárlás, előleg."
        actions={
          canEdit ? (
            <Button type="button" onClick={() => setContactModal('create')}>
              <Plus size={14} />
              Új személy
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <HeroCard
          className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
          label="Összes kintlévőség"
          icon={HandCoins}
          value={fmt(summary.totalOutstanding)}
          hint="Amit másoknak adtál át (megtakarításból, utalással vagy készpénzben), és még vissza kellene kapnod — nem hitel, amit te tartozol."
          stats={[
            { label: 'Nyitott ügyek', value: String(summary.openContactCount), hint: 'személy hátralékkal' },
            { label: 'Visszakapva', value: fmt(summary.totalRepaid), hint: `a kiadott ${Math.round(insights.collectedShare)}%-a` },
            {
              label: 'Rendezve',
              value: `${insights.settledCount} / ${insights.contactCount}`,
              hint: 'személy teljesen visszafizetett',
            },
          ]}
        >
          <div className="mb-1.5 mt-3 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:mt-2 max-sm:h-1.5">
            <i
              className="block h-full rounded-full bg-white"
              style={{ width: `${insights.collectedShare}%` }}
            />
          </div>
          <div className="flex flex-wrap justify-between gap-2.5 text-[13px] max-sm:text-xs">
            <span>Visszakapva eddig: {fmt(summary.totalRepaid)}</span>
            <span>Összesen kiadva: {fmt(summary.totalLent)}</span>
          </div>
        </HeroCard>

        <DisclosureSection
          id="repayment-picture"
          title="Visszafizetési kép"
          description="A rögzített tételekből számolva."
          icon={ChartPie}
          statusLabel={`${summary.openContactCount} nyitott`}
          statusTone={summary.openContactCount > 0 ? 'warning' : 'success'}
          summary={`${Math.round(insights.collectedShare)}%`}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ProgressBar value={insights.collectedShare} max={100} size="md" tone="primary" />
            <DisclosureRows
              rows={[
                {
                  label: 'Visszakapott arány',
                  value: `${Math.round(insights.collectedShare)}%`,
                  hint: `${fmt(summary.totalRepaid)} / ${fmt(summary.totalLent)}`,
                  emphasis: true,
                },
                {
                  label: 'Legnagyobb nyitott kintlévőség',
                  value: insights.largestOpen ? fmt(insights.largestOpen.outstanding) : '—',
                  hint: insights.largestOpen?.name,
                },
                {
                  label: 'Legrégebbi nyitott tétel',
                  value: insights.oldestOpenEntryDate ? formatDate(insights.oldestOpenEntryDate) : '—',
                  hint: 'esedékesség nincs rögzítve, ezért lejárat nem számolható',
                },
                { label: 'Rögzített tételek', value: String(insights.entryCount) },
              ]}
            />
            <p className="inline-flex items-center gap-1.5 text-[13px] text-[#6E6A82]">
              <CalendarClock size={13} aria-hidden />
              Nyitott ügyek elöl, rendezett személyek a lista végén.
            </p>
          </div>
        </DisclosureSection>
      </div>

      <div className="max-sm:hidden"><MetricStrip items={metrics} columns={4} variant="separated" gridClassName="grid-cols-2 md:grid-cols-4" /></div>

      {sortedContacts.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="Még nincs kintlévőség"
          description={
            isReader
              ? 'Az adminisztrátor még nem vett fel senkit.'
              : 'Add hozzá azt, akinek adtál pénzt, kölcsönt vagy közös vásárlás miatt előleget.'
          }
          action={
            canEdit ? (
              <Button type="button" onClick={() => setContactModal('create')}>
                <Plus size={14} />
                Első személy
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-3.5 max-sm:gap-2.5">
          <h2 className="inline-flex items-center gap-2 text-[17px] font-bold text-[#211D33]">
            <UserRound size={18} aria-hidden className="text-[#5748D6]" />
            Személyek
            <span className="text-[13px] font-semibold text-[#6E6A82]">
              {summary.openContactCount} nyitott · {insights.settledCount} rendezett
            </span>
          </h2>
          {sortedContacts.map((contact) => (
            <ReceivableContactPanel
              key={contact.id}
              contact={contact}
              canEdit={canEdit}
              onEditContact={() => setContactModal(contact)}
              onDeleteContact={() => handleDeleteContact(contact)}
              onAddEntry={(type) => setEntryModal({ contact, entry: null, defaultType: type })}
              onEditEntry={(entry) => setEntryModal({ contact, entry, defaultType: entry.entryType })}
              onDeleteEntry={(entry) => handleDeleteEntry(contact, entry)}
            />
          ))}
        </div>
      )}

      <ReceivableContactModal
        open={contactModal !== null}
        contact={contactModalEntity}
        onClose={() => setContactModal(null)}
        onSaved={(c, mode) => void handleContactSaved(c, mode)}
      />

      <ReceivableEntryModal
        open={entryModal !== null}
        contact={entryModal?.contact ?? null}
        entry={entryModal?.entry ?? null}
        defaultEntryType={entryModal?.defaultType ?? 'lent'}
        onClose={() => setEntryModal(null)}
        onSaved={(c) => void handleEntrySaved(c)}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
