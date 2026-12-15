'use client';

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AnimatePresence } from 'motion/react';
import { AsyncStepProgress, PageHeader, EmptyState, HeroCard, IconPod, SectionPanel, StatusPill } from '@/components/design';
import { TierGatedAiPanel } from '@/components/subscription/TierGatedAiPanel';
import { buildTravelGenerationSteps } from '@/config/travel-generation-steps';
import type { AsyncStepProgressStep } from '@/components/design/async-step-progress';
import { useTravelPageData, type TravelFormInput } from '@/hooks/useTravelPageData';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { useAuthStore } from '@/stores/useAuthStore';
import { canAccessModule, canUseModuleWithTier } from '@/helpers/module-access';
import { canEditHousehold } from '@/utils/household-role';
import type { AiMeta, AiTravelPlan } from '@/types';
import type { SavedTravelPlanRecord } from '@/types/travel';
import { Lock, MapPinned, Wallet } from 'lucide-react';
import { formatHUF, sortByEntryDateDesc } from '@/utils';
import { frameRemainingStat } from '@/utils/frame-label';
import { transportVisual } from './travel-visual';
import { TravelForm } from './travel-form';
import { TravelResult } from './travel-result';
import { TravelHistoryPanel } from './travel-history-panel';
import { TravelPageSkeleton } from './travel-page-skeleton';
import Link from 'next/link';

const defaultFormValues: TravelFormInput = {
  destination: '',
  originLocation: 'Budapest',
  durationDays: '5',
  totalBudget: '',
  targetDate: '',
  travelersCount: '2',
  tripStyle: 'mixed',
  accommodationPreference: 'mixed',
  transportMode: 'mixed',
  transportAlreadyBooked: false,
  accommodationAlreadyBooked: false,
  carFuelConsumption: '7',
};

export function TravelPage() {
  const user = useAuthStore((s) => s.user);
  const {
    generatePlan,
    saveAsGoal,
    deleteSavedPlan,
    savedPlans,
    historyLoading,
    initialLoaded,
  } = useTravelPageData();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const hasPermission = canUseModuleWithTier(user, 'travel_planner');
  const canSaveGoal =
    !!user && canEditHousehold(user) && canUseModuleWithTier(user, 'savings');

  const [plan, setPlan] = useState<AiTravelPlan | null>(null);
  const [planSessionKey, setPlanSessionKey] = useState(0);
  const latestAdjustedPlanRef = useRef<AiTravelPlan | null>(null);
  const [meta, setMeta] = useState<AiMeta | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingGoal, setIsSavingGoal] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [progressSession, setProgressSession] = useState(0);
  const [generationSteps, setGenerationSteps] = useState<AsyncStepProgressStep[]>([]);

  const form = useForm<TravelFormInput>({ defaultValues: defaultFormValues });
  const targetDate = form.watch('targetDate');

  const handleGenerate = form.handleSubmit(async (values) => {
    setGenerationSteps(buildTravelGenerationSteps(values));
    setProgressSession((session) => session + 1);
    setProgressOpen(true);
    setIsGenerating(true);
    setPlan(null);
    setMeta(null);
    try {
      const next = await generatePlan(values);
      if (next) {
        setPlan(next.plan);
        setPlanSessionKey((key) => key + 1);
        setMeta(next.meta);
      }
    } finally {
      setIsGenerating(false);
    }
  });

  const handleSaveGoal = async () => {
    const currentPlan = latestAdjustedPlanRef.current ?? plan;
    if (!currentPlan || !canSaveGoal) return;
    setIsSavingGoal(true);
    try {
      await saveAsGoal(currentPlan, form.getValues('targetDate'));
    } finally {
      setIsSavingGoal(false);
    }
  };

  const handleLoadHistory = (record: SavedTravelPlanRecord) => {
    setPlan({ ...record.plan, saved_plan_id: record.id });
    setPlanSessionKey(record.id);
    setMeta(null);
    form.reset({
      destination: record.destination,
      originLocation: record.origin_location ?? 'Budapest',
      durationDays: String(record.duration_days),
      totalBudget: String(record.total_budget),
      targetDate: record.target_date ?? '',
      travelersCount: String(record.travelers_count),
      tripStyle: (record.trip_style as TravelFormInput['tripStyle']) ?? 'mixed',
      accommodationPreference:
        (record.accommodation_preference as TravelFormInput['accommodationPreference']) ?? 'mixed',
      transportMode: (record.transport_mode as TravelFormInput['transportMode']) ?? 'mixed',
      transportAlreadyBooked: record.transport_already_booked,
      accommodationAlreadyBooked: record.accommodation_already_booked ?? false,
      carFuelConsumption: record.car_fuel_consumption_l100 ? String(record.car_fuel_consumption_l100) : '7',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeletePlan = (record: SavedTravelPlanRecord) => {
    requestDelete({
      title: 'Utazási terv törlése',
      message: `Biztosan törlöd a „${record.destination}” tervet? Ez a művelet nem vonható vissza.`,
      confirmText: 'Törlés',
      onConfirm: async () => {
        const ok = await deleteSavedPlan(record.id);
        if (ok && plan?.saved_plan_id === record.id) {
          setPlan(null);
          setMeta(null);
        }
      },
    });
  };

  const latestSavedPlan = sortByEntryDateDesc(
    savedPlans,
    (saved) => saved.created_at ?? saved.target_date,
    (saved) => saved.id,
  )[0];

  if (!hasPermission) {
    const noModuleAccess = user && !canAccessModule(user, 'travel_planner');

    return (
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 pb-24 lg:pb-0">
        <PageHeader
          breadcrumbs={[{ label: 'Okos eszközök' }, { label: 'Utazástervező' }]}
          title="AI Utazástervező"
          description="Reális költségvetés, közlekedés és napi program — a háztartás pénzügyeivel összehangolva."
        />
        <EmptyState
          icon={noModuleAccess ? Lock : MapPinned}
          title={noModuleAccess ? 'Hozzáférés megtagadva' : 'Nem elérhető'}
          description={
            noModuleAccess
              ? 'Az utazástervezőhöz nincs jogosultságod. Kérd meg a háztartás adminisztrátorát a Beállításokban.'
              : 'Az utazástervező modul nincs bekapcsolva, vagy a csomagod nem tartalmazza.'
          }
          action={
            <Link href="/" className="inline-flex min-h-11 items-center px-3 text-sm font-medium text-primary hover:underline">
              Vissza a vezérlőpultra
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 pb-24 lg:pb-0">
      <PageHeader
        breadcrumbs={[{ label: 'Okos eszközök' }, { label: 'Utazástervező' }]}
        title="AI Utazástervező"
        description={
          canSaveGoal
            ? 'Reális utazási költség autóval, repülővel vagy vonattal — menthető megtakarítási célként.'
            : 'Reális utazási költségterv. Olvasó jogosultsággal a megtakarítási cél mentése nem elérhető.'
        }
      />

      <TierGatedAiPanel
        featureLabel="AI Utazástervező"
        icon={MapPinned}
        title="Prémium utazástervezés"
        description="Determinisztikus minimum árak + AI program. Nem 5 000 Ft-os repülő — valós üzemanyag, jegy, szállás."
      >
        <div className="flex flex-col gap-4 max-sm:gap-3">
          {!initialLoaded ? (
            <TravelPageSkeleton />
          ) : (
            <>
              {!plan && latestSavedPlan ? (
                <HeroCard
                  className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
                  label={`Legutóbbi mentett terv · ${latestSavedPlan.destination}`}
                  value={formatHUF(latestSavedPlan.total_estimated_cost)}
                  icon={transportVisual(latestSavedPlan.transport_mode).icon}
                  hint="A mentett terv becsült költsége. Új terv generálásával frissül; kifizetett részt nem tartalmaz."
                  stats={[
                    { label: 'Költségkeret', value: formatHUF(latestSavedPlan.total_budget) },
                    {
                      ...frameRemainingStat(latestSavedPlan.total_budget - latestSavedPlan.total_estimated_cost, formatHUF),
                      hint:
                        latestSavedPlan.total_budget >= latestSavedPlan.total_estimated_cost
                          ? 'A becsült költség belefér a keretbe'
                          : 'A becsült költség meghaladja a keretet',
                    },
                    { label: 'Napok', value: String(latestSavedPlan.duration_days) },
                    { label: 'Utazók', value: `${latestSavedPlan.travelers_count} fő` },
                    { label: 'Mentett tervek', value: String(savedPlans.length) },
                  ]}
                />
              ) : null}

              {!plan && !latestSavedPlan && !historyLoading ? (
                <SectionPanel
                  title="Még nincs utazási terv"
                  description="Add meg az úti célt és a költségkeretet — a terv becsült költsége és a keretből maradó rész itt jelenik meg."
                  icon={MapPinned}
                  badge={<StatusPill status="primary">Új terv</StatusPill>}
                >
                  <div className="flex items-center gap-3 text-sm text-[#6E6A82]">
                    <IconPod icon={Wallet} tone="primary" />
                    <span>
                      Nincs mentett terv és megtakarítási cél sem kapcsolódik még utazáshoz, ezért itt
                      nem mutatunk becsült összeget.
                    </span>
                  </div>
                </SectionPanel>
              ) : null}

              {savedPlans.length > 0 || historyLoading ? (
                <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
                  <div className="min-w-0">
                    <TravelForm form={form} isGenerating={isGenerating} onSubmit={handleGenerate} />
                  </div>
                  <aside className="min-w-0">
                    <TravelHistoryPanel
                      plans={savedPlans}
                      loading={historyLoading}
                      onLoad={handleLoadHistory}
                      onDelete={handleDeletePlan}
                    />
                  </aside>
                </div>
              ) : (
                <TravelForm form={form} isGenerating={isGenerating} onSubmit={handleGenerate} />
              )}

              <AnimatePresence>
                {progressOpen && generationSteps.length > 0 ? (
                  <AsyncStepProgress
                    key={progressSession}
                    steps={generationSteps}
                    running={isGenerating}
                    title="Utazási terv összeállítása"
                    onComplete={() => setProgressOpen(false)}
                  />
                ) : null}
              </AnimatePresence>

              {plan ? (
                <TravelResult
                  key={planSessionKey}
                  plan={plan}
                  formValues={form.getValues()}
                  targetDate={targetDate || null}
                  meta={meta}
                  canSaveGoal={canSaveGoal}
                  isSavingGoal={isSavingGoal}
                  onSaveAsGoal={() => void handleSaveGoal()}
                  onPlanChange={(adjusted) => {
                    latestAdjustedPlanRef.current = adjusted;
                  }}
                />
              ) : null}
            </>
          )}
        </div>
      </TierGatedAiPanel>

      <ConfirmDeleteModal />
    </div>
  );
}
