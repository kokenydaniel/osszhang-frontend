'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Droplets,
  Flame,
  Gauge,
  LayoutGrid,
  Plus,
  ReceiptText,
  Sun,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { NativeSelect } from '@/components/ui/native-select';
import { EmptyState, ModulePageSkeleton } from '@/components/design';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { useMetersStore } from '@/stores/metersStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { LoadableStatus } from '@/utils/loadable-status';
import {
  canEditHousehold,
  isHouseholdReader,
  isPartialHouseholdUser,
} from '@/utils/household-role';
import { canUseFeature } from '@/helpers/check-access';
import { utilitiesClient, metersClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { utilitiesCalculations } from '@/calculations/utilities';
import { metersCalculations } from '@/calculations/meters';
import {
  agentTaskStatusAfter,
  groupUtilityServices,
  UTILITY_SERVICE_LABELS,
  UTILITY_SERVICE_TYPES,
  type UtilityServiceGroup,
} from '@/calculations/utility-services';
import { UTILITIES_HOME_PATH, type UtilitiesView } from '@/config/utility-routes';
import { resolveUtilitiesSettings } from '@/settings/utilities';
import { formatDisplayName } from '@/utils/person-name';
import { today } from '@/utils/dates';
import type { Meter } from '@/types/meters';
import type {
  UtilityAgentOverview,
  UtilityAgentTask,
  UtilityBill,
  UtilityService,
  UtilityServiceType,
} from '@/types/utilities';
import { UtilitiesPageContent } from '@/components/utilities/utilities-page-content';
import { UtilitiesBillModal } from '@/components/utilities/bill-modal/bill-modal';
import { MetersPage } from '@/components/meters/meters-page';
import { MetersReadingModal } from '@/components/meters/meters-reading-modal';
import { ServiceInstrument } from './service-instrument';
import { AgentPanel, type AgentTaskAction } from './agent-panel';
import { DocumentExtractModal } from './document-extract-modal';
import { ServiceEditorModal } from './service-editor-modal';

const TYPE_ICONS: Record<UtilityServiceType, LucideIcon> = {
  gas: Flame,
  water: Droplets,
  electricity: Zap,
  solar: Sun,
  other: ReceiptText,
};

const VIEW_LABELS: Array<{ view: UtilitiesView; label: string; icon: LucideIcon }> = [
  { view: 'overview', label: 'Áttekintés', icon: LayoutGrid },
  { view: 'bills', label: 'Számlák és elszámolás', icon: ReceiptText },
  { view: 'meters', label: 'Órák és leolvasások', icon: Gauge },
];

export function UtilitiesHomePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthStore();
  const { selectedMonth, selectedYear } = usePeriodStore();
  const { addNotification } = useNotificationStore();
  const bills = useUtilitiesStore((state) => state.bills);
  const settlements = useUtilitiesStore((state) => state.settlements);
  const utilitiesStatus = useUtilitiesStore((state) => state.status);
  const meters = useMetersStore((state) => state.meters);
  const metersStatus = useMetersStore((state) => state.status);

  const isPartial = isPartialHouseholdUser(user);
  const isReader = isHouseholdReader(user);
  const canEdit = canEditHousehold(user);
  const splitEnabled =
    (user?.household?.utility_split_enabled ?? false) && canUseFeature(user, 'utility_split');
  const splitCtx = useMemo(() => utilitiesCalculations.splitContextFor(user), [user]);
  const splitLabels = useMemo(() => utilitiesCalculations.resolveSplitLabels(user), [user]);
  const members = useMemo(
    () =>
      (user?.household?.users ?? []).map((member) => ({
        id: Number(member.id),
        first_name: member.first_name ?? '',
        last_name: member.last_name ?? '',
        role: member.role,
        name: formatDisplayName(member.first_name, member.last_name) || 'Családtag',
      })),
    [user?.household?.users],
  );

  const [services, setServices] = useState<UtilityService[]>([]);
  const [agentOverview, setAgentOverview] = useState<UtilityAgentOverview | null>(null);
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<UtilityBill | null>(null);
  const [documentOpen, setDocumentOpen] = useState(false);
  const [serviceEditor, setServiceEditor] = useState<{
    service: UtilityService | null;
    initialType: UtilityServiceType;
    meterIds: number[];
    billIds: number[];
  } | null>(null);
  const [readingMeter, setReadingMeter] = useState<Meter | null>(null);
  const [payingBill, setPayingBill] = useState<UtilityBill | null>(null);
  const [payDate, setPayDate] = useState(today());
  const [payerUserId, setPayerUserId] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);

  const viewParam = searchParams.get('view');
  const view: UtilitiesView = isPartial
    ? 'bills'
    : viewParam === 'bills' || viewParam === 'meters'
      ? viewParam
      : 'overview';
  const serviceParam = searchParams.get('service');
  const typeParam = searchParams.get('type') as UtilityServiceType | null;

  useEffect(() => {
    void useUtilitiesStore.getState().fetch();
    if (!isPartial && user?.household?.id) {
      void useMetersStore.getState().fetch(user.household.id);
    }
  }, [isPartial, user?.household?.id]);

  const monthKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const refreshAgent = useCallback(async () => {
    if (isPartial) return;
    const [servicesRes, overviewRes] = await Promise.all([
      utilitiesClient.getServices({ silent: true }),
      utilitiesClient.getAgentOverview(monthKey, { silent: true }),
    ]);
    if (servicesRes && servicesRes[0] === StatusCodes.Http200) {
      setServices(servicesRes[1].services);
    }
    if (overviewRes && overviewRes[0] === StatusCodes.Http200) {
      setAgentOverview(overviewRes[1]);
    }
  }, [isPartial, monthKey]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (isPartial) return;
      const [servicesRes, overviewRes] = await Promise.all([
        utilitiesClient.getServices({ silent: true }),
        utilitiesClient.getAgentOverview(monthKey, { silent: true }),
      ]);
      if (cancelled) return;
      if (servicesRes && servicesRes[0] === StatusCodes.Http200) setServices(servicesRes[1].services);
      if (overviewRes && overviewRes[0] === StatusCodes.Http200) setAgentOverview(overviewRes[1]);
    })();
    return () => {
      cancelled = true;
    };
  }, [isPartial, monthKey]);

  const groups = useMemo(
    () => groupUtilityServices(services, isPartial ? [] : meters, bills),
    [bills, isPartial, meters, services],
  );
  const selectedGroup: UtilityServiceGroup | null =
    groups.find((group) => group.key === serviceParam || String(group.service?.id) === serviceParam)
    ?? groups.find((group) => typeParam != null && group.serviceType === typeParam)
    ?? groups[0]
    ?? null;
  const selectedType: UtilityServiceType =
    selectedGroup?.serviceType
    ?? (typeParam && UTILITY_SERVICE_TYPES.includes(typeParam) ? typeParam : 'gas');
  const agentService =
    agentOverview?.services.find(
      (entry) =>
        (selectedGroup?.service != null && entry.serviceId === selectedGroup.service.id)
        || (selectedGroup?.service == null && entry.serviceId == null && entry.serviceType === selectedType),
    ) ?? null;

  const navigate = (nextView: UtilitiesView, group: UtilityServiceGroup | null, type?: UtilityServiceType) => {
    const params = new URLSearchParams();
    if (nextView !== 'overview') params.set('view', nextView);
    if (group) params.set('service', group.key);
    else if (type) params.set('type', type);
    const query = params.toString();
    router.replace(query ? `${UTILITIES_HOME_PATH}?${query}` : UTILITIES_HOME_PATH, { scroll: false });
  };

  const openServiceEditor = (group: UtilityServiceGroup | null) => {
    setServiceEditor({
      service: group?.service ?? null,
      initialType: group?.serviceType ?? selectedType,
      meterIds: group?.meters.map((meter) => meter.id) ?? [],
      billIds: group?.bills.map((bill) => bill.id) ?? [],
    });
  };

  const handleBillSaved = (bill: UtilityBill) => {
    if (useUtilitiesStore.getState().bills.some((item) => item.id === bill.id)) {
      useUtilitiesStore.getState().patchBill(bill.id, bill);
    } else {
      useUtilitiesStore.getState().appendBill(bill);
    }
    void refreshAgent();
  };

  const openPayBill = (bill: UtilityBill) => {
    const settings = resolveUtilitiesSettings(user?.household);
    setPayingBill(bill);
    setPayDate(bill.paidDate?.slice(0, 10) || today());
    setPayerUserId(
      utilitiesCalculations.defaultPayerUserId({
        bill,
        memberIds: members.map((member) => member.id),
        partnerId: splitLabels.partnerId,
        configuredDefaultUserId: settings.default_payer_user_id,
        currentUserId: user?.id != null ? Number(user.id) : null,
      }),
    );
  };

  const savePayment = async (clear: boolean) => {
    if (!payingBill) return;
    setPaying(true);
    const payload = clear
      ? utilitiesCalculations.buildUnpayPayload()
      : utilitiesCalculations.buildPaymentPayload(payerUserId, payDate, splitLabels.partnerId);
    try {
      // Same bill record the budget reads: no duplicate is created.
      const res = await utilitiesClient.update(payingBill.id, payload);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error('payment failed');
      useUtilitiesStore.getState().patchBill(payingBill.id, res[1]);
      addNotification(clear ? 'Kifizetés visszavonva.' : 'Kifizetés rögzítve.', 'success');
      setPayingBill(null);
      void refreshAgent();
    } catch {
      addNotification('A kifizetés mentése nem sikerült.', 'error');
    } finally {
      setPaying(false);
    }
  };

  const handleTaskAction = async (task: UtilityAgentTask, action: AgentTaskAction): Promise<boolean> => {
    const until = action === 'snooze'
      ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      : undefined;
    const res = await utilitiesClient.actOnAgentTask(task.id, action, until);
    if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
      addNotification('A teendő kezelése nem sikerült.', 'error');
      return false;
    }
    setAgentOverview((current) =>
      current
        ? {
            ...current,
            tasks: current.tasks.map((item) =>
              item.id === task.id ? { ...item, status: agentTaskStatusAfter(action) } : item,
            ),
          }
        : current,
    );
    addNotification(
      action === 'approve'
        ? 'Teendő jóváhagyva. Visszavonható.'
        : action === 'undo'
          ? 'Jóváhagyás visszavonva.'
          : action === 'snooze'
            ? 'Teendő egy hétre elhalasztva.'
            : 'Teendő elutasítva.',
      'success',
    );
    void refreshAgent();
    return true;
  };

  const saveReading = async (
    meterId: number,
    values: { date: string; value: string; isReset: boolean; isOfficial: boolean },
    editingReadingId: number | null,
  ) => {
    const payload = metersCalculations.buildReadingPayload({
      meterId,
      date: values.date,
      value: values.value,
      isReset: values.isReset,
      isOfficial: values.isOfficial,
    });
    const res = editingReadingId != null
      ? await metersClient.updateReading(meterId, editingReadingId, payload)
      : await metersClient.addReading(meterId, payload);
    if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
      throw new Error('reading failed');
    }
    useMetersStore.getState().patchMeter(meterId, res[1]);
    addNotification('Leolvasás rögzítve.', 'success');
    void refreshAgent();
  };

  const initialLoading =
    (utilitiesStatus === LoadableStatus.Unloaded || utilitiesStatus === LoadableStatus.Loading)
    && bills.length === 0;

  if (initialLoading) {
    return (
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5">
        <ModulePageSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5">
      <header className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-tight text-[#0B3D6E]">Rezsi és közművek</h1>
          <p className="text-sm leading-snug text-[#5A7188]">
            {isPartial
              ? 'A saját részed a közös számlákból és az elszámolás.'
              : 'Óra, fogyasztás, számla és elszámolás szolgáltatásonként egy helyen.'}
          </p>
        </div>
        {canEdit && !isPartial ? (
          <Button
            type="button"
            size="sm"
            className="min-h-11 shrink-0 font-bold"
            onClick={() => openServiceEditor(null)}
          >
            <Plus size={15} aria-hidden /> Új szolgáltatás
          </Button>
        ) : null}
      </header>

      {!isPartial ? (
        <>
          <nav aria-label="Szolgáltatás választó" className="flex min-w-0 flex-wrap gap-2">
            {UTILITY_SERVICE_TYPES.map((type) => {
              const typeGroups = groups.filter((group) => group.serviceType === type);
              const Icon = TYPE_ICONS[type];
              if (typeGroups.length <= 1) {
                const group = typeGroups[0] ?? null;
                const active = selectedGroup != null && group != null
                  ? selectedGroup.key === group.key
                  : selectedType === type && selectedGroup == null;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => navigate(view, group, type)}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                      active
                        ? 'border-[#0B3D6E] bg-[#0B3D6E] text-white'
                        : 'border-[#D9E2EF] bg-white text-[#43546E]'
                    }`}
                  >
                    <Icon size={15} aria-hidden /> {UTILITY_SERVICE_LABELS[type]}
                    {group?.unlinked ? <span className="text-[11px] font-semibold opacity-80">összekötés nélkül</span> : null}
                  </button>
                );
              }
              return typeGroups.map((group) => {
                const active = selectedGroup?.key === group.key;
                return (
                  <button
                    key={group.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => navigate(view, group)}
                    className={`inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                      active
                        ? 'border-[#0B3D6E] bg-[#0B3D6E] text-white'
                        : 'border-[#D9E2EF] bg-white text-[#43546E]'
                    }`}
                  >
                    <Icon size={15} aria-hidden className="shrink-0" />
                    <span className="truncate">{group.label}</span>
                  </button>
                );
              });
            })}
          </nav>

          <div className="grid grid-cols-3 gap-1 rounded-[12px] border border-[#D9E2EF] bg-white p-1" role="tablist" aria-label="Nézet">
            {VIEW_LABELS.map(({ view: itemView, label, icon: Icon }) => (
              <button
                key={itemView}
                type="button"
                role="tab"
                aria-selected={view === itemView}
                onClick={() => navigate(itemView, selectedGroup, selectedType)}
                className={`inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-[9px] px-2 text-[12.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                  view === itemView ? 'bg-[#0B3D6E] text-white' : 'text-[#43546E]'
                }`}
              >
                <Icon size={15} aria-hidden className="shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {view === 'overview' && !isPartial ? (
        selectedGroup ? (
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <ServiceInstrument
              group={selectedGroup}
              agentService={agentService}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              canEdit={canEdit}
              splitEnabled={splitEnabled}
              splitCtx={splitCtx}
              members={members}
              splitLabels={splitLabels}
              onPhoto={() => setDocumentOpen(true)}
              onManualReading={setReadingMeter}
              onEditService={() => openServiceEditor(selectedGroup)}
              onPayBill={openPayBill}
              onEditBill={(bill) => {
                setEditingBill(bill);
                setBillModalOpen(true);
              }}
            />
            <AgentPanel
              overview={agentOverview}
              agentService={agentService}
              serviceLabel={selectedGroup.label}
              canEdit={canEdit}
              onTaskAction={handleTaskAction}
            />
          </div>
        ) : (
          <EmptyState
            icon={TYPE_ICONS[selectedType]}
            title={`${UTILITY_SERVICE_LABELS[selectedType]}: még nincs adat`}
            description="Nincs ehhez a típushoz óra vagy számla rögzítve. Hozz létre szolgáltatást, vagy rögzíts számlát kézzel — a fotózás sosem kötelező."
            action={
              canEdit ? (
                <span className="flex flex-wrap justify-center gap-2">
                  <Button type="button" size="sm" className="min-h-11 font-bold" onClick={() => openServiceEditor(null)}>
                    <Plus size={15} aria-hidden /> Szolgáltatás létrehozása
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11 font-bold"
                    onClick={() => {
                      setEditingBill(null);
                      setBillModalOpen(true);
                    }}
                  >
                    <ReceiptText size={15} aria-hidden /> Számla kézi rögzítése
                  </Button>
                </span>
              ) : undefined
            }
          />
        )
      ) : null}

      {view === 'bills' ? (
        <UtilitiesPageContent
          data={{ bills, settlements }}
          embedded
          onRefresh={() => void useUtilitiesStore.getState().fetch(true)}
          onOpenNewBill={() => {
            setEditingBill(null);
            setBillModalOpen(true);
          }}
          onEditBill={(bill) => {
            setEditingBill(bill);
            setBillModalOpen(true);
          }}
        />
      ) : null}

      {view === 'meters' && !isPartial ? <MetersPage embedded /> : null}
      {view === 'meters' && metersStatus === LoadableStatus.Error ? (
        <p className="text-sm text-[#9A5B06]">Az órák betöltése nem sikerült. A számlák ettől még elérhetők.</p>
      ) : null}
      {isReader && !isPartial ? (
        <p className="text-xs text-[#5A6B84]">Csak nézés: módosításhoz szerkesztési jog kell.</p>
      ) : null}

      <UtilitiesBillModal
        open={billModalOpen}
        editingBill={editingBill}
        onClose={() => {
          setBillModalOpen(false);
          setEditingBill(null);
        }}
        onSaved={(bill) => {
          handleBillSaved(bill);
          setBillModalOpen(false);
          setEditingBill(null);
        }}
      />
      {documentOpen ? (
      <DocumentExtractModal
        open
        serviceId={selectedGroup?.service?.id ?? null}
        serviceType={selectedType}
        meterId={selectedGroup?.meters[0]?.id ?? null}
        splitParticipants={splitEnabled ? splitCtx.defaultParticipants : null}
        onClose={() => setDocumentOpen(false)}
        onSaved={handleBillSaved}
      />
      ) : null}
      {serviceEditor ? (
        <ServiceEditorModal
          open
          service={serviceEditor.service}
          initialType={serviceEditor.initialType}
          meters={meters}
          bills={bills}
          preselectedMeterIds={serviceEditor.meterIds}
          preselectedBillIds={serviceEditor.billIds}
          onClose={() => setServiceEditor(null)}
          onSaved={(service) => {
            setServices((current) => {
              const exists = current.some((item) => item.id === service.id);
              return exists
                ? current.map((item) => (item.id === service.id ? service : item))
                : [...current, service];
            });
            void useUtilitiesStore.getState().fetch(true);
            if (user?.household?.id) void useMetersStore.getState().fetch(user.household.id, true);
            void refreshAgent();
          }}
          onDeleted={(serviceId) => {
            setServices((current) => current.filter((item) => item.id !== serviceId));
            void refreshAgent();
          }}
        />
      ) : null}
      <MetersReadingModal
        open={readingMeter != null}
        target={readingMeter ? { mode: 'create', meter: readingMeter } : null}
        meters={meters}
        onClose={() => setReadingMeter(null)}
        onSave={async (meterId, values, editingId) => {
          await saveReading(meterId, values, editingId);
          setReadingMeter(null);
        }}
      />
      <Modal
        isOpen={payingBill != null}
        onClose={() => setPayingBill(null)}
        title="Mikor fizetted be?"
      >
        {payingBill ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void savePayment(false);
            }}
          >
            <p className="text-sm leading-relaxed text-[#43546E]">
              {payingBill.type} · határidő {payingBill.dueDate}. Ugyanez a számla jelenik meg a
              költségvetésben is, nem készül második tétel.
            </p>
            <FormField label="Kifizetés napja">
              <Input
                type="date"
                aria-label="Kifizetés napja"
                className="min-h-11"
                value={payDate}
                onChange={(event) => setPayDate(event.target.value)}
                required
              />
            </FormField>
            <FormField label="Ki fizette?">
              <NativeSelect
                aria-label="Ki fizette"
                className="min-h-11"
                value={payerUserId ?? ''}
                onChange={(event) => setPayerUserId(event.target.value ? Number(event.target.value) : null)}
              >
                <option value="">Nincs megadva</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </NativeSelect>
            </FormField>
            {payingBill.paidDate || payingBill.paidBy ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 self-start font-bold text-destructive hover:bg-destructive/10"
                disabled={paying}
                onClick={() => void savePayment(true)}
              >
                Kifizetés visszavonása
              </Button>
            ) : null}
            <ModalFormFooter
              onCancel={() => setPayingBill(null)}
              submitLabel="Kifizettem"
              loading={paying}
            />
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
