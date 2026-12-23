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
import { DatePicker } from '@/components/ui/DatePicker';
import { FormField } from '@/components/ui/FormField';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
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
  detailGroupsByProperty,
  detailUtilityServiceGroups,
  filterDetailGroups,
  groupUtilityServices,
  isInternetUtilityName,
  latestBill,
  UTILITY_SERVICE_LABELS,
  UTILITY_SERVICE_TYPES,
  type UtilityServiceGroup,
} from '@/calculations/utility-services';
import {
  canPartialAttachToBill,
  utilityDocumentSignal,
  type UtilityDocumentSignal,
} from '@/calculations/utility-document-link';
import { UTILITIES_HOME_PATH, type UtilitiesView } from '@/config/utility-routes';
import { resolveUtilitiesSettings } from '@/settings/utilities';
import { resolveMetersSettings } from '@/settings/meters';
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
import { ServiceAnnualChart, ServiceInstrument } from './service-instrument';
import { AgentPanel, AgentDecisionBanner, type AgentTaskAction } from './agent-panel';
import { DocumentExtractModal } from './document-extract-modal';
import { ServiceEditorModal } from './service-editor-modal';

const TYPE_ICONS: Record<UtilityServiceType, LucideIcon> = {
  gas: Flame,
  water: Droplets,
  electricity: Zap,
  solar: Sun,
  other: ReceiptText,
};

const VIEW_LABELS: Array<{ view: UtilitiesView; label: string; shortLabel: string; icon: LucideIcon }> = [
  { view: 'bills', label: 'Rezsi tételek', shortLabel: 'Rezsi tételek', icon: ReceiptText },
  { view: 'meters', label: 'Közműórák', shortLabel: 'Közműórák', icon: Gauge },
  { view: 'overview', label: 'Részletek', shortLabel: 'Részletek', icon: LayoutGrid },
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
  const [documentBill, setDocumentBill] = useState<UtilityBill | null>(null);
  const [serviceEditor, setServiceEditor] = useState<{
    service: UtilityService | null;
    initialType: UtilityServiceType;
    initialName?: string;
    initialPropertyLabel?: string | null;
  } | null>(null);
  const [readingMeter, setReadingMeter] = useState<Meter | null>(null);
  const [detailQuery, setDetailQuery] = useState('');
  const [payingBill, setPayingBill] = useState<UtilityBill | null>(null);
  const [payDate, setPayDate] = useState(today());
  const [payerUserId, setPayerUserId] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);

  const viewParam = searchParams.get('view');
  // Simple first screen: the month's utility items, then the meters.
  // Instrument, annual chart and agent details live under Részletek.
  const view: UtilitiesView = isPartial
    ? 'bills'
    : viewParam === 'meters' || viewParam === 'overview'
      ? viewParam
      : 'bills';
  const serviceParam = searchParams.get('service');
  const typeParam = searchParams.get('type') as UtilityServiceType | null;

  useEffect(() => {
    void useUtilitiesStore.getState().fetch();
    if (user?.household?.id) {
      void useMetersStore.getState().fetch(user.household.id);
    }
  }, [user?.household?.id]);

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

  const metersSettings = useMemo(
    () => resolveMetersSettings(user?.household),
    [user?.household],
  );
  const groups = useMemo(
    () => groupUtilityServices(services, isPartial ? [] : meters, bills, {
      locationGroups: metersSettings.location_groups,
      members,
      defaultPropertyLabel: metersSettings.default_location,
    }),
    [bills, isPartial, members, meters, metersSettings.default_location, metersSettings.location_groups, services],
  );
  // Részletek shows only real configured contracts and real meters.
  // Legacy bill-name groups stay on the Rezsi tételek tab (labels
  // below still come from the full grouping) and never flood this
  // selector with every name variant.
  const detailGroups = useMemo(() => detailUtilityServiceGroups(groups), [groups]);
  const validTypeParam =
    typeParam && UTILITY_SERVICE_TYPES.includes(typeParam) ? typeParam : null;
  // An old link may still carry a legacy bill-group key: land on the
  // detail group holding those bills (via the attached meter), not on
  // the legacy group itself.
  const legacyParamGroup = serviceParam
    ? groups.find((group) => group.key === serviceParam && !detailGroups.some((item) => item.key === group.key))
    : undefined;
  const paramMeterId = serviceParam?.startsWith('meter:')
    ? Number(serviceParam.slice('meter:'.length))
    : null;
  const selectedGroup: UtilityServiceGroup | null =
    detailGroups.find((group) => group.key === serviceParam || String(group.service?.id) === serviceParam)
    ?? (paramMeterId != null && Number.isFinite(paramMeterId)
      ? detailGroups.find((group) => group.meters.some((meter) => meter.id === paramMeterId)) ?? null
      : null)
    ?? (legacyParamGroup
      ? detailGroups.find((group) =>
          group.bills.some((bill) => legacyParamGroup.bills.some((item) => item.id === bill.id))
          || group.meters.some((meter) => legacyParamGroup.meters.some((item) => item.id === meter.id)))
        ?? null
      : null)
    ?? (validTypeParam
      ? detailGroups.find((group) => group.serviceType === validTypeParam) ?? null
      : detailGroups[0] ?? null);
  const meterLabels = useMemo(() => {
    const labels: Record<number, string> = {};
    for (const meter of meters) {
      labels[meter.id] = meter.location?.trim()
        ? `${meter.location.trim()} · ${meter.name}`
        : meter.name;
    }
    return labels;
  }, [meters]);
  const selectedType: UtilityServiceType =
    selectedGroup?.serviceType ?? validTypeParam ?? 'gas';
  // The agent calculates only for an explicitly configured contract;
  // other records never borrow another contract's forecast.
  const agentService =
    selectedGroup?.service == null
      ? null
      : agentOverview?.services.find((entry) => entry.serviceId === selectedGroup.service?.id) ?? null;
  const billGroupLabels = useMemo(() => {
    const labels: Record<number, string> = {};
    for (const group of groups) {
      // Legacy bills are normal rows: no group label above them. Only a
      // configured contract adds a distinguishing property/contract line.
      if (!group.service) continue;
      for (const bill of group.bills) {
        if (group.label !== bill.type) labels[bill.id] = group.label;
      }
    }
    return labels;
  }, [groups]);

  const currentUserId = user?.id != null ? Number(user.id) : null;
  const attachableBillIds = useMemo(() => {
    const ids: Record<number, boolean> = {};
    for (const bill of bills) {
      ids[bill.id] = canEdit
        || (isPartial && canPartialAttachToBill(bill, currentUserId, {
          defaultParticipants: splitCtx.defaultParticipants,
          partnerId: splitCtx.partnerId,
        }));
    }
    return ids;
  }, [bills, canEdit, currentUserId, isPartial, splitCtx.defaultParticipants, splitCtx.partnerId]);

  // AI/document state comes from the attached document and the meter
  // the user chose for that bill — nothing is waiting to be linked.
  const billAgentSignals = useMemo(() => {
    const signals: Record<number, UtilityDocumentSignal> = {};
    for (const bill of bills) {
      if (bill.dueDate.slice(0, 7) !== monthKey) continue;
      const meter = bill.meterId != null
        ? meters.find((item) => item.id === bill.meterId) ?? null
        : null;
      signals[bill.id] = utilityDocumentSignal(bill, meter);
    }
    return signals;
  }, [bills, meters, monthKey]);

  const agentDocumentSummary = useMemo(() => {
    const summary = { withDocumentAndMeter: 0, withDocumentOnly: 0, withoutDocument: 0 };
    for (const bill of bills) {
      if (bill.dueDate.slice(0, 7) !== monthKey) continue;
      if (bill.documentExtractionId != null && bill.meterId != null) summary.withDocumentAndMeter += 1;
      else if (bill.documentExtractionId != null) summary.withDocumentOnly += 1;
      else summary.withoutDocument += 1;
    }
    return summary;
  }, [bills, monthKey]);

  const selectedGroupBill = selectedGroup ? latestBill(selectedGroup.bills) : null;
  const selectedGroupSignal = selectedGroupBill
    ? utilityDocumentSignal(
        selectedGroupBill,
        selectedGroupBill.meterId != null
          ? meters.find((item) => item.id === selectedGroupBill.meterId) ?? null
          : null,
      )
    : null;

  const documentBills = useMemo(
    () => bills.filter(
      (bill) => !isInternetUtilityName(bill.type) && attachableBillIds[bill.id],
    ),
    [attachableBillIds, bills],
  );
  const documentMeters = useMemo(() => {
    if (!isPartial) return meters;
    // A partial participant chooses only among meters already tied to
    // their own/shared bills; "Nincs óra" is always available.
    const ownBillIds = new Set(documentBills.map((bill) => bill.id));
    const ownServiceIds = new Set(
      documentBills.map((bill) => bill.serviceId).filter((id) => id != null),
    );
    return meters.filter(
      (meter) => documentBills.some((bill) => bill.meterId === meter.id)
        || (meter.serviceId != null && ownServiceIds.has(meter.serviceId))
        || services.some(
          (service) => ownServiceIds.has(service.id)
            && service.meterIds.includes(meter.id)
            && service.billIds.some((id) => ownBillIds.has(id)),
        ),
    );
  }, [documentBills, isPartial, meters, services]);

  const openDocument = (bill: UtilityBill | null = null) => {
    setDocumentBill(bill);
    setDocumentOpen(true);
  };

  const navigate = (nextView: UtilitiesView, group: UtilityServiceGroup | null, type?: UtilityServiceType) => {
    const params = new URLSearchParams();
    params.set('view', nextView);
    if (group) params.set('service', group.key);
    else if (type) params.set('type', type);
    const query = params.toString();
    router.replace(query ? `${UTILITIES_HOME_PATH}?${query}` : UTILITIES_HOME_PATH, { scroll: false });
  };

  const openServiceEditor = (group: UtilityServiceGroup | null) => {
    setServiceEditor({
      service: group?.service ?? null,
      initialType: group?.serviceType ?? selectedType,
      initialName: group?.contractLabel,
      initialPropertyLabel: group?.propertyLabel ?? null,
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

  // Selector search only when the list is long enough to need it; the
  // selected contract always stays in the options so the select never
  // silently shows a different contract than the page below it.
  const detailSearchable = detailGroups.length > 8;
  const filteredDetailGroups = detailSearchable
    ? filterDetailGroups(detailGroups, detailQuery)
    : detailGroups;
  const visibleDetailGroups = selectedGroup
    && !filteredDetailGroups.some((group) => group.key === selectedGroup.key)
    ? [selectedGroup, ...filteredDetailGroups]
    : filteredDetailGroups;
  const detailOptionLabel = (group: UtilityServiceGroup): string => {
    const sameDisplay = detailGroups.filter(
      (item) => item.propertyLabel === group.propertyLabel
        && item.contractLabel === group.contractLabel,
    );
    if (sameDisplay.length <= 1) return group.contractLabel;
    const withType = `${group.contractLabel} · ${UTILITY_SERVICE_LABELS[group.serviceType]}`;
    const sameWithType = sameDisplay.filter((item) => item.serviceType === group.serviceType);
    return sameWithType.length <= 1
      ? withType
      : `${withType} · ${group.service ? 'szerződés' : 'óra'}`;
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
      <header className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
        <div className="min-w-0 w-full sm:w-auto sm:flex-1">
          <h1 className="break-words text-[26px] font-bold leading-tight text-[#0B3D6E]">Rezsi és közművek</h1>
          <p className="text-sm leading-snug text-[#5A7188]">
            {isPartial
              ? 'A saját részed a közös számlákból és az elszámolás.'
              : 'Rezsi tételek és közműórák egy helyen. Dokumentumot nem kötelező feltölteni.'}
          </p>
        </div>
        {canEdit || isPartial ? (
          <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:flex-wrap">
            {canEdit ? (
              <Button
                type="button"
                size="sm"
                className="min-h-11 font-bold"
                onClick={() => {
                  setEditingBill(null);
                  setBillModalOpen(true);
                }}
              >
                <Plus size={15} aria-hidden /> Új rezsitétel
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 font-bold"
              onClick={() => openDocument()}
            >
              <ReceiptText size={15} aria-hidden /> Számla feltöltése
            </Button>
          </span>
        ) : null}
      </header>

      {!isPartial ? (
        <>
          <div className="grid grid-cols-3 gap-1 rounded-[12px] border border-[#D9E2EF] bg-white p-1" role="tablist" aria-label="Nézet">
            {VIEW_LABELS.map(({ view: itemView, label, shortLabel, icon: Icon }) => (
              <button
                key={itemView}
                type="button"
                role="tab"
                aria-label={label}
                aria-selected={view === itemView}
                onClick={() => navigate(itemView, selectedGroup, selectedType)}
                className={`flex min-h-11 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-1.5 py-1.5 text-[12px] font-bold sm:gap-2 sm:px-2.5 sm:text-[12.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                  view === itemView ? 'bg-[#0B3D6E] text-white' : 'text-[#43546E]'
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden>
                  <Icon size={15} />
                </span>
                <span className="whitespace-nowrap leading-tight lg:hidden">{shortLabel}</span>
                <span className="hidden whitespace-nowrap leading-tight lg:inline">{label}</span>
              </button>
            ))}
          </div>

          {view === 'overview' ? (
            <div className="flex min-w-0 flex-wrap items-end gap-2.5">
              {detailGroups.length > 1 ? (
                <div className="min-w-0 flex-1 basis-56">
                  {detailSearchable ? (
                    <div className="mb-2">
                      <FormField label="Keresés a szerződések és órák között">
                        <Input
                          type="search"
                          aria-label="Keresés a szerződések és órák között"
                          className="min-h-11"
                          placeholder="Pl. gáz, nyaraló, villanyóra"
                          value={detailQuery}
                          onChange={(event) => setDetailQuery(event.target.value)}
                        />
                      </FormField>
                      {filteredDetailGroups.length === 0 ? (
                        <p className="mt-1.5 text-[13px] leading-snug text-[#9A5B06]">
                          Nincs találat erre a keresésre. A jelenleg mutatott szerződés marad a
                          listában.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  <FormField label="Szolgáltatás / szerződés">
                    <NativeSelect
                      aria-label="Szolgáltatás és szerződés választó"
                      className="min-h-11"
                      value={selectedGroup?.key ?? ''}
                      onChange={(event) => {
                        const group = detailGroups.find((item) => item.key === event.target.value);
                        if (group) navigate(view, group);
                      }}
                    >
                      {!selectedGroup ? (
                        <option value="" disabled>Válassz szerződést vagy órát</option>
                      ) : null}
                      {detailGroupsByProperty(visibleDetailGroups).map((bucket) => (
                        <optgroup key={bucket.propertyLabel} label={bucket.propertyLabel}>
                          {bucket.groups.map((group) => (
                            <option key={group.key} value={group.key}>
                              {detailOptionLabel(group)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </NativeSelect>
                  </FormField>
                </div>
              ) : detailGroups.length === 1 && selectedGroup ? (
                <p className="min-w-0 flex-1 basis-56 break-words text-[15px] font-bold leading-tight text-[#0B3D6E]">
                  {selectedGroup.label}
                </p>
              ) : null}
              {canEdit ? (
                <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0 font-bold" onClick={() => openServiceEditor(null)}>
                  <Plus size={15} aria-hidden /> Új szolgáltatás / szerződés
                </Button>
              ) : null}
              <p className="w-full text-[13px] leading-relaxed text-[#5A6B84]">
                Óraállás, éves grafikon és AI részletek egy szerződéshez. Számlát a
                Rezsi tételeknél csatolsz a konkrét tételhez, ott választod ki az órát is.
              </p>
            </div>
          ) : null}
        </>
      ) : null}

      {view === 'overview' && !isPartial ? (
        selectedGroup ? (
          <div className="flex min-w-0 flex-col gap-4">
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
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
              readingReminderDay={metersSettings.reading_reminder_day}
              meters={meters}
              onAttachDocument={(bill) => openDocument(bill)}
              onManualReading={setReadingMeter}
              onEditService={() => openServiceEditor(selectedGroup)}
              onPayBill={openPayBill}
              onEditBill={(bill) => {
                setEditingBill(bill);
                setBillModalOpen(true);
              }}
            />
            <div className="min-w-0 xl:sticky xl:top-4">
              <AgentPanel
                overview={agentOverview}
                agentService={agentService}
                serviceLabel={selectedGroup.label}
                serviceType={selectedType}
                serviceId={selectedGroup.service?.id ?? null}
                canEdit={canEdit}
                documentSignal={selectedGroupSignal}
                onTaskAction={handleTaskAction}
              />
            </div>
          </div>
          <ServiceAnnualChart
            key={selectedGroup.key}
            group={selectedGroup}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
          />
          </div>
        ) : (
          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
            <EmptyState
              icon={TYPE_ICONS[selectedType]}
              title={`${UTILITY_SERVICE_LABELS[selectedType]}: még nincs adat`}
              description={
                selectedType === 'solar'
                  ? 'Nincs napelem szolgáltatás, óra vagy számla rögzítve. Létrehozás után itt jelenik meg a vételezés, a betáplálás, a termelés és az önfogyasztás, szaldó vagy bruttó elszámolással. A számla képernyőképe vagy PDF-je feltölthető, de sosem kötelező.'
                  : 'Ehhez a típushoz még nincs valódi szerződés vagy óra rögzítve, ezért itt nincs mit mutatni. Hozz létre szolgáltatást / szerződést, vagy rögzíts órát a Közműórák fülön. A rezsi tételek ettől még a Rezsi tételek fülön elérhetők, számlát ott csatolsz a konkrét tételhez — a fotózás sosem kötelező.'
              }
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
                      onClick={() => openDocument()}
                    >
                      <ReceiptText size={15} aria-hidden /> Számla feltöltése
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
            <div className="min-w-0 xl:sticky xl:top-4">
              <AgentPanel
                overview={agentOverview}
                agentService={agentService}
                serviceLabel={UTILITY_SERVICE_LABELS[selectedType]}
                serviceType={selectedType}
                serviceId={null}
                canEdit={canEdit}
                onTaskAction={handleTaskAction}
              />
            </div>
          </div>
        )
      ) : null}

      {(view === 'bills' || view === 'meters') && !isPartial ? (
        <AgentDecisionBanner
          overview={agentOverview}
          documentSummary={agentDocumentSummary}
          onOpen={() => navigate('overview', selectedGroup, selectedType)}
        />
      ) : null}

      {view === 'bills' ? (
        <UtilitiesPageContent
          data={{ bills, settlements }}
          embedded
          billGroupLabels={billGroupLabels}
          billAgentSignals={billAgentSignals}
          canAttachDocument={canEdit || isPartial}
          attachableBillIds={attachableBillIds}
          meterLabels={meterLabels}
          onAttachDocument={(bill) => openDocument(bill)}
          onOpenAgent={(bill) => {
            const group = detailGroups.find((item) => item.bills.some((entry) => entry.id === bill.id))
              ?? detailGroups.find((item) => bill.serviceId != null && item.service?.id === bill.serviceId)
              ?? detailGroups.find((item) => bill.meterId != null
                && item.meters.some((meter) => meter.id === bill.meterId))
              ?? selectedGroup;
            navigate('overview', group, group?.serviceType ?? selectedType);
          }}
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

      {view === 'meters' && !isPartial ? (
        <MetersPage embedded />
      ) : null}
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
          initialBill={documentBill}
          bills={documentBills}
          meters={documentMeters}
          initialMonthKey={monthKey}
          members={members}
          hasSolarService={services.some((service) => service.serviceType === 'solar')
            || meters.some((meter) => meter.serviceType === 'solar')}
          splitParticipants={splitEnabled ? splitCtx.defaultParticipants : null}
          canCreateNew={!isPartial && !documentBill}
          onClose={() => {
            setDocumentOpen(false);
            setDocumentBill(null);
          }}
          onSaved={(bill) => {
            handleBillSaved(bill);
            navigate('bills', selectedGroup, selectedType);
          }}
        />
      ) : null}
      {serviceEditor ? (
        <ServiceEditorModal
          open
          service={serviceEditor.service}
          initialType={serviceEditor.initialType}
          initialName={serviceEditor.initialName}
          initialPropertyLabel={serviceEditor.initialPropertyLabel}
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
              <DatePicker value={payDate} onChange={setPayDate} required />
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
