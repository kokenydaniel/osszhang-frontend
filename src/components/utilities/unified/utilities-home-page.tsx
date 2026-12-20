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
  suggestUtilityAssignment,
  utilityPropertyLabels,
  UTILITY_SERVICE_LABELS,
  UTILITY_SERVICE_TYPES,
  type UtilityServiceGroup,
} from '@/calculations/utility-services';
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
  { view: 'overview', label: 'Rendezés és részletek', shortLabel: 'Rendezés', icon: LayoutGrid },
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
    meterIds: number[];
    billIds: number[];
  } | null>(null);
  const [readingMeter, setReadingMeter] = useState<Meter | null>(null);
  const [payingBill, setPayingBill] = useState<UtilityBill | null>(null);
  const [payDate, setPayDate] = useState(today());
  const [payerUserId, setPayerUserId] = useState<number | null>(null);
  const [paying, setPaying] = useState(false);

  const viewParam = searchParams.get('view');
  // Simple first screen: the month's utility items, then the meters.
  // Property/contract linking and the agent live under Rendezés.
  const view: UtilitiesView = isPartial
    ? 'bills'
    : viewParam === 'meters' || viewParam === 'overview'
      ? viewParam
      : 'bills';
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
  const propertyLabels = useMemo(() => utilityPropertyLabels(groups), [groups]);
  const validTypeParam =
    typeParam && UTILITY_SERVICE_TYPES.includes(typeParam) ? typeParam : null;
  const selectedGroup: UtilityServiceGroup | null =
    groups.find((group) => group.key === serviceParam || String(group.service?.id) === serviceParam)
    ?? (validTypeParam
      ? groups.find((group) => group.serviceType === validTypeParam) ?? null
      : groups[0] ?? null);
  const selectedType: UtilityServiceType =
    selectedGroup?.serviceType ?? validTypeParam ?? 'gas';
  // The agent calculates only for an explicitly configured contract.
  // Pending legacy records never borrow another contract's forecast.
  const agentService =
    selectedGroup?.service == null
      ? null
      : agentOverview?.services.find((entry) => entry.serviceId === selectedGroup.service?.id) ?? null;
  const selectedProperty = selectedGroup?.propertyLabel ?? 'Hozzárendelésre vár';
  const assignmentSuggestion = selectedGroup
    ? suggestUtilityAssignment(selectedGroup, groups)
    : null;
  const unlinkedGroups = useMemo(() => groups.filter((group) => group.unlinked), [groups]);
  const bulkSuggestions = useMemo(
    () => unlinkedGroups
      .map((group) => ({ group, suggestion: suggestUtilityAssignment(group, groups) }))
      .filter((entry) => entry.suggestion != null),
    [groups, unlinkedGroups],
  );
  const [bulkAssigning, setBulkAssigning] = useState(false);
  const billGroupLabels = useMemo(() => {
    const labels: Record<number, string> = {};
    for (const group of groups) {
      for (const bill of group.bills) labels[bill.id] = group.label;
    }
    return labels;
  }, [groups]);

  const billAgentSignals = useMemo(() => {
    const signals: Record<number, { label: string; detail?: string; tone?: 'info' | 'warning' | 'success' }> = {};
    for (const bill of bills) {
      if (bill.dueDate.slice(0, 7) !== monthKey) continue;
      const pendingTask = bill.serviceId != null
        ? agentOverview?.tasks.find(
            (task) => task.status === 'pending' && task.serviceId === bill.serviceId,
          )
        : undefined;
      if (pendingTask) {
        signals[bill.id] = {
          label: 'AI döntésre vár',
          detail: pendingTask.title,
          tone: 'warning',
        };
        continue;
      }
      const overview = bill.serviceId != null
        ? agentOverview?.services.find((entry) => entry.serviceId === bill.serviceId)
        : undefined;
      const anomaly = overview?.anomalies?.[0];
      if (anomaly) {
        signals[bill.id] = {
          label: 'AI ellenőrzést javasol',
          detail: anomaly.title ?? anomaly.summary,
          tone: 'warning',
        };
        continue;
      }
      if (overview?.quota?.status === 'warning' || overview?.quota?.status === 'exceeded') {
        signals[bill.id] = {
          label: 'AI: kedvezményes keret figyelmeztetés',
          detail: overview.quota.remaining != null
            ? `${overview.quota.remaining} ${overview.quota.unit ?? ''} maradt a keretből`
            : undefined,
          tone: 'warning',
        };
        continue;
      }
      if (overview?.forecast?.expectedAmount != null) {
        signals[bill.id] = {
          label: `AI becslés: ${new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 }).format(overview.forecast.expectedAmount)} Ft`,
          detail: 'A következő számla becsült összege; részletek koppintásra.',
          tone: 'info',
        };
        continue;
      }
      if (bill.documentExtractionId != null) {
        signals[bill.id] = {
          label: 'AI: számla csatolva',
          detail: 'A dokumentum adatai ehhez a tételhez kapcsolódnak.',
          tone: 'success',
        };
      }
    }
    return signals;
  }, [agentOverview, bills, monthKey]);
  const documentGroup = documentBill
    ? groups.find((group) => group.bills.some((bill) => bill.id === documentBill.id))
      ?? groups.find((group) => group.service?.id === documentBill.serviceId)
      ?? selectedGroup
    : selectedGroup;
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
      meterIds: group?.meters.map((meter) => meter.id) ?? [],
      billIds: group?.bills.map((bill) => bill.id) ?? [],
    });
  };

  const openSuggestedAssignment = () => {
    if (!selectedGroup || !assignmentSuggestion) return;
    const candidate = groups.find((group) => group.key === assignmentSuggestion.groupKey);
    if (candidate?.service) {
      setServiceEditor({
        service: candidate.service,
        initialType: candidate.serviceType,
        initialName: candidate.contractLabel,
        initialPropertyLabel: candidate.propertyLabel,
        meterIds: assignmentSuggestion.meterIds,
        billIds: assignmentSuggestion.billIds,
      });
      return;
    }
    setServiceEditor({
      service: null,
      initialType: selectedGroup.serviceType,
      initialName: candidate?.contractLabel ?? selectedGroup.contractLabel,
      initialPropertyLabel: candidate?.propertyLabel ?? selectedGroup.propertyLabel,
      meterIds: assignmentSuggestion.meterIds,
      billIds: assignmentSuggestion.billIds,
    });
  };

  const assignToExistingService = async (serviceId: number): Promise<boolean> => {
    if (!selectedGroup) return false;
    const service = services.find((item) => item.id === serviceId);
    if (!service) return false;
    const res = await utilitiesClient.updateService(service.id, {
      name: service.name,
      serviceType: service.serviceType,
      propertyLabel: service.propertyLabel ?? null,
      providerName: service.providerName ?? null,
      contractType: service.contractType ?? null,
      settlementMode: service.settlementMode ?? null,
      tariffName: service.tariffName ?? null,
      unit: service.unit ?? null,
      currency: service.currency ?? 'HUF',
      advanceAmount: service.advanceAmount ?? null,
      baseFee: service.baseFee ?? null,
      discountedLimit: service.discountedLimit ?? null,
      discountedUnitPrice: service.discountedUnitPrice ?? null,
      overLimitUnitPrice: service.overLimitUnitPrice ?? null,
      weatherLocationLabel: service.weatherLocationLabel ?? null,
      weatherLatitude: service.weatherLatitude ?? null,
      weatherLongitude: service.weatherLongitude ?? null,
      occupants: service.occupants ?? null,
      meterIds: [...new Set([...service.meterIds, ...selectedGroup.meters.map((m) => m.id)])],
      billIds: [...new Set([...service.billIds, ...selectedGroup.bills.map((b) => b.id)])],
    });
    if (!res || res[0] !== StatusCodes.Http200) {
      addNotification('A hozzárendelés nem sikerült.', 'error');
      return false;
    }
    addNotification('Hozzárendelve. Az összekötés a szolgáltatásnál visszavonható.', 'success');
    setServices((current) => current.map((item) => (item.id === service.id ? res[1] : item)));
    void useUtilitiesStore.getState().fetch(true);
    if (user?.household?.id) void useMetersStore.getState().fetch(user.household.id, true);
    void refreshAgent();
    navigate(view, { ...selectedGroup, key: `service:${service.id}`, service: res[1] });
    return true;
  };

  /**
   * One explicit approval for every unambiguous suggestion. Each link
   * stays reversible in the service editor; records are not renamed
   * or merged, only attached to a property + contract.
   */
  const approveAllSuggestions = async () => {
    if (bulkAssigning || bulkSuggestions.length === 0) return;
    setBulkAssigning(true);
    let done = 0;
    try {
      const handledMeterIds = new Set<number>();
      const handledBillIds = new Set<number>();
      for (const { group, suggestion } of bulkSuggestions) {
        if (!suggestion) continue;
        const meterIds = suggestion.meterIds.filter((id) => !handledMeterIds.has(id));
        const billIds = suggestion.billIds.filter((id) => !handledBillIds.has(id));
        if (meterIds.length === 0 && billIds.length === 0) continue;
        const candidate = groups.find((item) => item.key === suggestion.groupKey);
        let ok = false;
        if (candidate?.service) {
          const service = candidate.service;
          const res = await utilitiesClient.updateService(service.id, {
            name: service.name,
            serviceType: service.serviceType,
            propertyLabel: service.propertyLabel ?? null,
            meterIds: [...new Set([...service.meterIds, ...meterIds])],
            billIds: [...new Set([...service.billIds, ...billIds])],
          });
          ok = res != null && res[0] === StatusCodes.Http200;
        } else {
          const res = await utilitiesClient.createService({
            name: candidate?.contractLabel ?? group.contractLabel,
            serviceType: group.serviceType,
            propertyLabel: candidate?.propertyLabel ?? group.propertyLabel,
            meterIds,
            billIds,
          });
          ok = res != null && (res[0] === StatusCodes.Http200 || res[0] === StatusCodes.Http201);
        }
        if (ok) {
          done += 1;
          meterIds.forEach((id) => handledMeterIds.add(id));
          billIds.forEach((id) => handledBillIds.add(id));
        }
      }
      if (done > 0) {
        addNotification(
          `${done} hozzárendelés jóváhagyva. Mindegyik visszavonható a szolgáltatás szerkesztőjében.`,
          'success',
        );
        void useUtilitiesStore.getState().fetch(true);
        if (user?.household?.id) void useMetersStore.getState().fetch(user.household.id, true);
        void refreshAgent();
      } else {
        addNotification('A hozzárendelés nem sikerült. Próbáld egyesével.', 'error');
      }
    } finally {
      setBulkAssigning(false);
    }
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
              : 'Rezsi tételek és közműórák egy helyen. Dokumentumot nem kötelező feltölteni.'}
          </p>
        </div>
        {canEdit || isPartial ? (
          <span className="flex shrink-0 flex-wrap gap-2">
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
                className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-[9px] px-2.5 py-1.5 text-[12.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                  view === itemView ? 'bg-[#0B3D6E] text-white' : 'text-[#43546E]'
                }`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden>
                  <Icon size={15} />
                </span>
                <span className="min-w-0 text-left leading-tight lg:hidden">{shortLabel}</span>
                <span className="hidden min-w-0 text-left leading-tight lg:inline">{label}</span>
              </button>
            ))}
          </div>

          {view === 'overview' ? (
            <>
          <p className="text-[13px] leading-relaxed text-[#5A6B84]">
            Itt kötheted össze opcionálisan a számlát és az órát ingatlanonként és
            szerződésenként. A normál használathoz nem kell: a rezsi tételek és az
            óraállások enélkül is működnek.
          </p>
          {canEdit ? (
            <Button type="button" size="sm" variant="outline" className="min-h-11 self-start font-bold" onClick={() => openServiceEditor(null)}>
              <Plus size={15} aria-hidden /> Új szolgáltatás / szerződés
            </Button>
          ) : null}
          {propertyLabels.length > 1 ? (
            <nav aria-label="Ingatlan választó" className="flex min-w-0 flex-wrap gap-2">
              {propertyLabels.map((property) => {
                const active = selectedProperty === property;
                const firstGroup = groups.find(
                  (group) => (group.propertyLabel ?? 'Hozzárendelésre vár') === property,
                );
                return (
                  <button
                    key={property}
                    type="button"
                    aria-pressed={active}
                    onClick={() => firstGroup && navigate(view, firstGroup)}
                    className={`inline-flex min-h-11 max-w-full items-center rounded-full border px-3.5 text-[13px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                      active
                        ? 'border-[#0B3D6E] bg-[#0B3D6E] text-white'
                        : 'border-[#D9E2EF] bg-white text-[#43546E]'
                    }`}
                  >
                    <span className="break-words">{property}</span>
                  </button>
                );
              })}
            </nav>
          ) : null}
          <nav aria-label="Szolgáltatás és szerződés választó" className="flex min-w-0 flex-wrap gap-2">
            {groups
              .filter(
                (group) =>
                  propertyLabels.length <= 1
                  || (group.propertyLabel ?? 'Hozzárendelésre vár') === selectedProperty,
              )
              .map((group) => {
                const Icon = TYPE_ICONS[group.serviceType];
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
                    <span className="break-words text-left">{group.label}</span>
                    {group.unlinked ? (
                      <span className="text-[11px] font-semibold opacity-80">hozzárendelésre vár</span>
                    ) : null}
                  </button>
                );
              })}
          </nav>

          {canEdit && unlinkedGroups.length > 0 ? (
            <details className="min-w-0 rounded-[12px] border border-[#F0D9AE] bg-[#FDF6E9] p-3.5">
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-[#7A4A06]">
                <span className="min-w-0 flex-1 break-words">
                  Hozzárendelésre vár: {unlinkedGroups.length} óra/számlacsoport
                </span>
                <span className="text-xs font-semibold">külön számoljuk, nem keverjük</span>
              </summary>
              <p className="mt-1 text-[13px] leading-relaxed text-[#7A4A06]">
                Ezek még nincsenek szerződéshez kötve, ezért fogyasztásuk és költségük nem
                keveredik más ingatlanéval vagy személyével. Egyértelmű esetben javaslatot
                mutatunk; mentés csak a jóváhagyásod után történik, és visszavonható.
              </p>
              <ul className="mt-2 flex flex-col divide-y divide-[#F0D9AE]">
                {unlinkedGroups.map((group) => {
                  const suggestion = suggestUtilityAssignment(group, groups);
                  return (
                    <li key={group.key} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[13px]">
                      <span className="min-w-0 flex-1 break-words font-semibold text-[#13233B]">
                        {group.label}
                        <span className="block text-xs font-medium text-[#7A4A06]">
                          {suggestion
                            ? `Javaslat: ${suggestion.label}`
                            : 'Nincs egyértelmű javaslat — válassz szerződést a csoport megnyitása után.'}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-[#E3C98F] bg-white px-3 text-xs font-bold text-[#7A4A06]"
                        onClick={() => navigate('overview', group)}
                      >
                        Megnyitás
                      </button>
                    </li>
                  );
                })}
              </ul>
              {bulkSuggestions.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  className="mt-2 min-h-11 font-bold"
                  loading={bulkAssigning}
                  onClick={() => void approveAllSuggestions()}
                >
                  {bulkSuggestions.length} egyértelmű javaslat jóváhagyása egyszerre
                </Button>
              ) : null}
            </details>
          ) : null}
            </>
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
              onPhoto={() => setDocumentOpen(true)}
              onManualReading={setReadingMeter}
              services={services}
              assignmentSuggestion={assignmentSuggestion}
              onAssignExisting={assignToExistingService}
              onAcceptSuggestion={openSuggestedAssignment}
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
                  : 'Nincs ehhez a típushoz óra vagy számla rögzítve. Hozz létre szolgáltatást, vagy rögzíts számlát kézzel — a fotózás sosem kötelező.'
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
          onAttachDocument={(bill) => openDocument(bill)}
          onOpenAgent={(bill) => {
            const group = groups.find((item) => item.bills.some((entry) => entry.id === bill.id))
              ?? groups.find((item) => item.service?.id === bill.serviceId)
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
        serviceId={documentBill?.serviceId ?? documentGroup?.service?.id ?? null}
        serviceType={documentGroup?.serviceType ?? selectedType}
        meterId={documentBill?.meterId ?? documentGroup?.meters[0]?.id ?? null}
        groupLabel={documentGroup?.label}
        contractLabel={documentBill?.type ?? documentGroup?.contractLabel}
        services={services}
        assignmentOptions={groups.map((group) => ({
          key: group.key,
          label: group.label,
          serviceId: group.service?.id ?? null,
          meterId: group.meters[0]?.id ?? null,
          contractLabel: group.contractLabel,
          serviceType: group.serviceType,
        }))}
        selectedAssignmentKey={documentGroup?.key}
        members={members}
        hasSolarService={selectedType === 'solar' || services.some((service) => service.serviceType === 'solar')}
        defaultDistribution={
          documentBill
            ? documentBill.splitRule === 'shared' ? 'shared' : 'private'
            : documentGroup && documentGroup.bills.length > 0
              && documentGroup.bills.every((bill) => bill.splitRule !== 'shared')
              ? 'private'
              : 'shared'
        }
        defaultPrivateOwnerId={
          documentBill?.privateOwnerUserId
          ?? documentGroup?.bills.find((bill) => bill.privateOwnerUserId != null)?.privateOwnerUserId
          ?? null
        }
        splitParticipants={documentBill?.splitParticipants ?? (splitEnabled ? splitCtx.defaultParticipants : null)}
        canCreateNew={!isPartial && !documentBill}
        initialBill={documentBill}
        onClose={() => {
          setDocumentOpen(false);
          setDocumentBill(null);
        }}
        onSaved={(bill) => {
          handleBillSaved(bill);
          const target = bill.serviceId
            ? groups.find((group) => group.service?.id === bill.serviceId)
            : selectedGroup;
          navigate('bills', target ?? documentGroup ?? selectedGroup, documentGroup?.serviceType ?? selectedType);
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
