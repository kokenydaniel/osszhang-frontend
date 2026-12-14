'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Command,
  Coins,
  Shield,
  Building2,
  HandCoins,
  MapPinned,
  Gauge,
  Home,
  PiggyBank,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  Wallet,
  Droplets,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { FormField } from '@/components/ui/FormField';
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import classNames from 'classnames';
import { APP_NAME } from '@/config/branding';
import { useAuthStore } from '@/stores/useAuthStore';
import { useInitStore } from '@/stores/useInit';
import { householdClient } from '@/lib/api-client';
import { useNotificationStore } from '@/stores/useNotificationStore';

import {
  ONBOARDING_CATEGORY_PRESETS,
  ONBOARDING_MODULE_OPTIONS,
  financialModelLabel,
  financialModelNeedsPrivateWallet,
  type FinancialModelId,
  type OnboardingModuleId,
} from '@/helpers/household-onboarding';
import {
  buildCategoriesFromAnswers,
  countAnsweredQuestions,
  DEFAULT_PERSONALIZATION_ANSWERS,
  HOUSEHOLD_VIBE_PRESETS,
  mergeCategoryList,
  ONBOARDING_BASE_CATEGORIES,
  recommendedModuleIds,
  type PersonalizationAnswer,
  type PersonalizationAnswers,
  type PersonalizationQuestionId,
} from '@/config/onboarding-personalization';
import { OnboardingPersonalizationStep } from '@/components/onboarding/OnboardingPersonalizationStep';
import { OnboardingFinancialModelStep } from '@/components/onboarding/OnboardingFinancialModelStep';
import { HOUSEHOLD_VIBE_ICONS } from '@/config/onboarding-icons';
import { formatGivenName } from '@/utils/person-name';
import { TierBadge } from '@/components/subscription/TierBadge';
import { tierForOnboardingFeature } from '@/helpers/household-onboarding';
import { buildOnboardingSavingsSettings } from '@/settings/savings';
import { StatusCodes } from '@/types/api';
import { ApiClientError } from '@/lib/api-client';
import { walletClient } from '@/lib/api-client';
import { openUpgradeModal } from '@/stores/useUpgradeModalStore';

const STEP_TITLES = ['Üdvözlünk', 'Pénzügyi modell', 'Rólatok', 'Modulok', 'Részletek', 'Indítás'];

const MODULE_ICONS: Record<OnboardingModuleId, React.ComponentType<{ size?: number; className?: string }>> = {
  budget: Wallet,
  savings: PiggyBank,
  debts: TrendingDown,
  utilities: Droplets,
  meters: Gauge,
  business: ShoppingBag,
  pocket_money: Coins,
  insurance: Shield,
  rental: Building2,
  receivables: HandCoins,
  travel_planner: MapPinned,
};

type ModuleSelection = Record<OnboardingModuleId, boolean>;

export function HouseholdOnboardingWizard() {
  const { user } = useAuthStore();
  const { initialize } = useInitStore();
  const { addNotification } = useNotificationStore();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [skipModalOpen, setSkipModalOpen] = useState(false);
  const [selectedVibe, setSelectedVibe] = useState<string | null>(null);
  const [financialModel, setFinancialModel] = useState<FinancialModelId | null>(null);

  const [householdName, setHouseholdName] = useState(user?.household?.name ?? '');
  const [modules, setModules] = useState<ModuleSelection>({
    budget: true,
    savings: false,
    debts: false,
    utilities: false,
    meters: false,
    business: false,
    pocket_money: false,
    insurance: false,
    rental: false,
    receivables: false,
    travel_planner: false,
  });
  const [personalization, setPersonalization] = useState<PersonalizationAnswers>(
    () => ({ ...DEFAULT_PERSONALIZATION_ANSWERS }),
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(() => [...ONBOARDING_BASE_CATEGORIES]);
  const [utilitySplit, setUtilitySplit] = useState(false);
  const [savingsSeparateGroup, setSavingsSeparateGroup] = useState(false);
  const [savingsSeparateName, setSavingsSeparateName] = useState('');
  const [businessName, setBusinessName] = useState('');

  const personalizedCategories = useMemo(
    () => buildCategoriesFromAnswers(personalization),
    [personalization],
  );

  const suggestedModules = useMemo(
    () => recommendedModuleIds(personalization),
    [personalization],
  );

  const enabledModules = useMemo(
    () => ONBOARDING_MODULE_OPTIONS.filter((m) => modules[m.id]),
    [modules],
  );

  const answeredCount = countAnsweredQuestions(personalization);

  const finalCategoryPreview = useMemo(
    () =>
      mergeCategoryList(
        selectedCategories,
        buildCategoriesFromAnswers(personalization),
        modules.business ? ['Vállalkozás'] : [],
      ),
    [selectedCategories, personalization, modules.business],
  );

  const toggleModule = (id: OnboardingModuleId) => {
    if (id === 'budget') return;
    setModules((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) => {
      const index = prev.findIndex((c) => c.toLowerCase() === cat.toLowerCase());
      if (index >= 0) return prev.filter((_, i) => i !== index);
      return [...prev, cat];
    });
  };

  const updatePersonalization = (id: PersonalizationQuestionId, answer: PersonalizationAnswer) => {
    setPersonalization((prev) => {
      const next = { ...prev, [id]: answer };
      const suggested = recommendedModuleIds(next);
      if (suggested.length > 0) {
        setModules((mods) => {
          const updated = { ...mods };
          for (const modId of suggested) {
            updated[modId] = true;
          }
          return updated;
        });
      }
      return next;
    });
  };

  const applyPersonalizationToCategories = () => {
    setSelectedCategories((prev) =>
      mergeCategoryList(ONBOARDING_BASE_CATEGORIES, buildCategoriesFromAnswers(personalization), prev),
    );
  };

  const applyAllSuggestedModules = () => {
    setModules((prev) => {
      const next = { ...prev };
      for (const id of suggestedModules) {
        next[id] = true;
      }
      return next;
    });
  };

  const canNext = () => {
    if (step === 0) return householdName.trim().length > 0 && selectedVibe !== null;
    if (step === 1) return financialModel !== null;
    if (step === 2) return answeredCount >= 3;
    if (step === 3) return modules.budget;
    if (step === 4) {
      if (modules.savings && savingsSeparateGroup && !savingsSeparateName.trim()) return false;
      if (modules.business && !businessName.trim()) return false;
      return true;
    }
    if (step === 5 && modules.business && !businessName.trim()) return false;
    return true;
  };

  const goNext = () => {
    if (step === 2) {
      applyPersonalizationToCategories();
    }
    if (step === 3 && modules.business) {
      setSelectedCategories((prev) => mergeCategoryList(prev, ['Vállalkozás']));
    }
    setStep((s) => s + 1);
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      const name = householdName.trim() || user?.household?.name || 'Háztartás';

      const res = await householdClient.update({
        name,
        onboarding_completed: true,
      });
      if (!res || res[0] !== StatusCodes.Http200) {
        throw new Error('update failed');
      }
      await useAuthStore.getState().fetchMe();

      setSkipModalOpen(false);
      await initialize();
      addNotification(
        'Az első beállítást később is befejezheted a Beállítások → Háztartás menüpontban.',
        'info',
      );
    } catch {
      addNotification('A művelet nem sikerült. Próbáld újra.', 'error');
      throw new Error('skip failed');
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      const finalCategories = mergeCategoryList(
        selectedCategories,
        buildCategoriesFromAnswers(personalization),
        modules.business ? ['Vállalkozás'] : [],
      );

      const payload: Parameters<typeof householdClient.update>[0] = {
        name: householdName.trim(),
        onboarding_completed: true,
        budget_enabled: modules.budget,
        savings_enabled: modules.savings,
        debts_enabled: modules.debts,
        utilities_enabled: modules.utilities,
        meters_enabled: modules.meters,
        business_enabled: modules.business,
        utility_split_enabled: modules.utilities ? utilitySplit : false,
      };

      if (modules.savings) {
        payload.savings_settings = buildOnboardingSavingsSettings(
          savingsSeparateGroup ? savingsSeparateName : undefined,
        );
      }

      if (modules.business) {
        if (!businessName.trim()) {
          addNotification('A vállalkozás megjelenő neve kötelező, ha a modul be van kapcsolva.', 'error');
          setSaving(false);
          return;
        }
        payload.business_name = businessName.trim();
      }

      const res = await householdClient.update(payload);
      if (!res || res[0] !== StatusCodes.Http200) {
        addNotification('A művelet nem sikerült. Próbáld újra.', 'error');
        setSaving(false);
        return;
      }

      if (modules.budget && finalCategories.length > 0) {
        await householdClient.updateCategories(finalCategories);
      }

      await useAuthStore.getState().fetchMe();

      let privateWalletPendingUpgrade = false;

      if (financialModel && financialModelNeedsPrivateWallet(financialModel)) {
        try {
          const res = await walletClient.create(
            { name: 'Saját privát kasszám', isShared: false },
            { silent: true },
          );
          const { useWalletStore } = await import('@/stores/useWalletStore');
          if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) throw new Error('API Error');
          const rawWallet = res[1];
          const created = {
            ...rawWallet,
            id: rawWallet.id,
            householdId: rawWallet.household_id,
            ownerId: rawWallet.owner_id,
            isShared: rawWallet.is_shared,
            manualBalance: rawWallet.manual_balance,
          };
          await useAuthStore.getState().fetchMe();
          useWalletStore.getState().setActiveWalletId(created.id);
        } catch (error: unknown) {
          if (error instanceof ApiClientError && (error.status === 403 || error.status === 402)) {
            privateWalletPendingUpgrade = true;
            openUpgradeModal({
              requiredTier: 'pro',
              featureLabel: 'A privát kasszád beállításához válts Pro csomagra!',
            });
          } else {
            throw error;
          }
        }
      }

      await initialize();

      if (privateWalletPendingUpgrade) {
        addNotification(
          'A háztartás kész — a közös kassza már használható. A privát kasszához Pro csomag kell.',
          'info',
        );
      } else {
        addNotification('A háztartás beállítva — jó munkát!', 'success');
      }
    } catch {
      addNotification('A beállítás mentése nem sikerült. Próbáld újra.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const firstName = formatGivenName(user?.first_name) || 'Admin';
  const activeVibe = HOUSEHOLD_VIBE_PRESETS.find((v) => v.id === selectedVibe);

  return (
    <div className="fixed inset-0 z-[600] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-[#211D33]/40"
        aria-hidden
      />

      <div className="relative z-10 flex max-h-[min(92dvh,880px)] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-t-[10px] border border-[#E6E3F2] bg-white text-[#211D33] sm:rounded-[10px]">
        <div className="shrink-0 border-b border-[#E6E3F2] bg-white px-[22px] py-4 max-sm:px-4 relative">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute top-3 right-3 rounded-[10px] text-[#6E6A82] hover:bg-[#EFEDFD] hover:text-[#211D33]"
            disabled={saving}
            aria-label="Beállítás későbbre halasztása"
            onClick={() => setSkipModalOpen(true)}
          >
            <X size={16} />
          </Button>

          <div className="flex items-start gap-3 pr-10">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#6D5DF6] text-white">
              <Command size={20} strokeWidth={2.5} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#5748D6]">
                Első beállítás · {step + 1} / {STEP_TITLES.length}
              </p>
              <h2 className="text-base font-bold text-[#211D33] tracking-tight mt-0.5">
                {STEP_TITLES[step]}
              </h2>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                {step === 0 && 'Kezdjük a nevetekkel — aztán pár játékos kérdés következik.'}
                {step === 1 && 'Válasszátok ki, hogyan kezelitek együtt a pénzügyeket — ehhez igazítjuk a kasszákat.'}
                {step === 2 && 'Egyesével jönnek a kérdések — a válaszaidból épül a költségvetés.'}
                {step === 3 && 'A válaszaid alapján ajánlott modulokat is kiemeltük.'}
                {step === 4 && 'Utolsó simítások — kategóriák és modul-specifikus beállítások.'}
                {step === 5 && 'Minden kész — indulhat a háztartás!'}
              </p>
            </div>
          </div>
          <div className="flex gap-1.5 mt-4">
            {STEP_TITLES.map((_, i) => (
              <div
                key={i}
                className={classNames(
                  'h-1 flex-1 rounded-full transition-colors',
                  i <= step ? 'bg-[#6D5DF6]' : 'bg-[#E6E3F2]',
                )}
              />
            ))}
          </div>
        </div>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-[22px] max-sm:p-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col gap-5"
            >
              {step === 0 && (
                <>
                  <Alert variant="primary" className="mb-2">
                    <Sparkles size={18} className="mt-0.5" />
                    <AlertDescription>
                      Szia, <strong>{firstName}</strong>! Mesélj egy kicsit magatokról — az {APP_NAME} ez alapján
                      személyre szabja a kategóriákat és modulokat.
                    </AlertDescription>
                  </Alert>

                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-bold text-[#6E6A82] uppercase tracking-[0.06em]">
                        Milyen háztartás vagytok?
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Segít a név javaslatában — a következő lépésben finomíthatod a részleteket.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {HOUSEHOLD_VIBE_PRESETS.map((vibe) => {
                        const VibeIcon = HOUSEHOLD_VIBE_ICONS[vibe.id];
                        return (
                          <motion.button
                            key={vibe.id}
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            onClick={() => {
                              setSelectedVibe(vibe.id);
                              if (!householdName.trim()) {
                                setHouseholdName(vibe.nameHint.replace('Pl. ', ''));
                              }
                            }}
                            className={classNames(
                              'flex items-start gap-3 rounded-[10px] border px-3 py-3 text-left transition-colors',
                              selectedVibe === vibe.id
                                ? 'border-[#6D5DF6] bg-[#EFEDFD] text-[#211D33] ring-1 ring-[#6D5DF6]/20'
                                : 'border-[#E6E3F2] bg-white text-[#6E6A82] hover:bg-[#F4F2FE]',
                            )}
                          >
                            <div
                              className={classNames(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
                                selectedVibe === vibe.id
                                  ? 'bg-primary/15 text-primary'
                                  : 'bg-[#F4F2FE] text-[#6E6A82]',
                              )}
                            >
                              <VibeIcon size={18} strokeWidth={1.75} />
                            </div>
                            <div className="min-w-0">
                              <span className="text-sm font-semibold text-foreground block">{vibe.label}</span>
                              <span
                                className={classNames(
                                  'text-[0.7rem] leading-snug mt-0.5 block',
                                  selectedVibe === vibe.id ? 'text-primary/90' : 'text-muted-foreground',
                                )}
                              >
                                {vibe.description}
                              </span>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  <FormField label="Háztartás neve">
                    <Input
                      value={householdName}
                      onChange={(e) => setHouseholdName(e.target.value)}
                      placeholder={activeVibe?.nameHint ?? 'Pl. Kovács család'}
                      autoFocus
                    />
                  </FormField>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Users size={15} />
                    <span>Később meghívhatsz családtagokat a Beállításokban.</span>
                  </div>
                </>
              )}

              {step === 1 && (
                <OnboardingFinancialModelStep value={financialModel} onChange={setFinancialModel} />
              )}

              {step === 2 && (
                <OnboardingPersonalizationStep
                  householdName={householdName}
                  answers={personalization}
                  onChange={updatePersonalization}
                  minAnswered={3}
                />
              )}

              {step === 3 && (
                <>
                  {suggestedModules.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2 min-w-0">
                          <Wand2 size={16} className="shrink-0 mt-0.5" />
                          <AlertDescription>
                            <strong>{suggestedModules.length} modult</strong> ajánlunk a válaszaid alapján — be is
                            kapcsoltuk őket, de bármelyiket kikapcsolhatod.
                          </AlertDescription>
                        </div>
                        <Button type="button" size="sm" variant="outline" onClick={applyAllSuggestedModules}>
                          Összes ajánlott
                        </Button>
                      </Alert>
                    </motion.div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ONBOARDING_MODULE_OPTIONS.map((mod) => {
                      const Icon = MODULE_ICONS[mod.id];
                      const active = modules[mod.id];
                      const locked = mod.id === 'budget';
                      const recommended = suggestedModules.includes(mod.id);
                      return (
                        <motion.button
                          key={mod.id}
                          type="button"
                          disabled={locked}
                          whileTap={locked ? undefined : { scale: 0.98 }}
                          onClick={() => toggleModule(mod.id)}
                          className={classNames(
                            'flex flex-col gap-2 rounded-[10px] border p-4 text-left transition-colors',
                            active
                              ? 'border-[#6D5DF6] bg-[#EFEDFD]/60 ring-1 ring-[#6D5DF6]/20'
                              : 'border-[#E6E3F2] bg-white hover:bg-[#F4F2FE]',
                            
                            locked && 'cursor-default opacity-95',
                          )}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div
                              className={classNames(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]',
                                active ? 'bg-[#EFEDFD] text-[#5748D6]' : 'bg-[#F4F2FE] text-[#6E6A82]',
                              )}
                            >
                              <Icon size={18} />
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              {mod.tier && <TierBadge tier={mod.tier} />}
                              {recommended && (
                                <span className="rounded-full border border-[#F2DCAE] bg-[#FDF0DC] px-[9px] py-[2px] text-xs font-bold text-[#9A5F04] whitespace-nowrap">
                                  Ajánlott
                                </span>
                              )}
                              <span
                                className={classNames(
                                  'rounded-full border px-[9px] py-[2px] text-xs font-bold whitespace-nowrap',
                                  active
                                    ? 'border-[#E6E3F2] bg-[#EFEDFD] text-[#5748D6]'
                                    : 'border-[#E6E3F2] bg-white text-[#6E6A82]',
                                )}
                              >
                                {active ? 'Be' : 'Ki'}
                              </span>
                            </div>
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-foreground">{mod.label}</p>
                            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{mod.description}</p>
                            {locked && (
                              <p className="text-[0.65rem] text-primary mt-2 font-medium">Alapmodul — mindig bekapcsolva</p>
                            )}
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </>
              )}

              {step === 4 && (
                <>
                  {modules.budget && (
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-foreground">Költségvetés kategóriák</h3>
                      <p className="text-xs text-muted-foreground">
                        A csillag ikonnal jelölt címkék a válaszaidból készültek — koppints, ha ki- vagy bekapcsolnád őket.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {mergeCategoryList(
                          ONBOARDING_BASE_CATEGORIES,
                          ONBOARDING_CATEGORY_PRESETS,
                          personalizedCategories,
                          selectedCategories,
                        ).map((cat) => {
                          const active = selectedCategories.some(
                            (c) => c.toLowerCase() === cat.toLowerCase(),
                          );
                          const fromPersonalization = personalizedCategories.some(
                            (c) => c.toLowerCase() === cat.toLowerCase(),
                          );
                          return (
                            <motion.button
                              key={cat}
                              type="button"
                              layout
                              whileTap={{ scale: 0.95 }}
                              onClick={() => toggleCategory(cat)}
                              className={classNames(
                                'inline-flex min-h-11 items-center gap-1 rounded-full border px-[13px] py-1.5 text-[13px] font-bold transition-colors sm:min-h-0',
                                active
                                  ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
                                  : 'border-[#E6E3F2] bg-white text-[#211D33] hover:bg-[#F4F2FE]',
                              )}
                            >
                              {fromPersonalization && active && <Sparkles size={11} className="shrink-0" />}
                              {cat}
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {modules.utilities && (
                    <Card variant="muted" className="p-0">
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-foreground">Rezsi megosztás</p>
                            <TierBadge tier={tierForOnboardingFeature('utility_split')} />
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Közös számlák elszámolása partnerekkel (partnert később állíthatod be).
                          </p>
                        </div>
                        <Switch checked={utilitySplit} onCheckedChange={setUtilitySplit} aria-label="Rezsi megosztás" />
                      </CardContent>
                    </Card>
                  )}

                  {modules.savings && (
                    <Card variant="muted" className="p-0">
                      <CardContent className="p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-foreground">Külön megtakarítási csoport</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Pl. utazás vagy egy személy külön szekcióban jelenik meg.
                            </p>
                          </div>
                          <Switch
                            checked={savingsSeparateGroup}
                            onCheckedChange={setSavingsSeparateGroup}
                            aria-label="Külön csoport"
                          />
                        </div>
                        {savingsSeparateGroup && (
                          <FormField label="Csoport neve">
                            <Input
                              value={savingsSeparateName}
                              onChange={(e) => setSavingsSeparateName(e.target.value)}
                              placeholder="pl. utazás alap"
                            />
                          </FormField>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {modules.business && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted-foreground">Shopify import</span>
                        <TierBadge tier={tierForOnboardingFeature('shopify')} />
                      </div>
                      <FormField label="Vállalkozás megjelenő neve">
                      <Input
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Pl. webshop neve — a menüben és a modulban így jelenik meg"
                      />
                    </FormField>
                    </div>
                  )}

                  {!modules.budget && !modules.utilities && !modules.savings && !modules.business && (
                    <p className="text-sm text-[#6E6A82] rounded-[10px] border border-dashed border-[#E6E3F2] bg-[#FAF9FF] px-4 py-3">
                      A kiválasztott modulokhoz nincs extra kérdés — mehetsz tovább az összegzéshez.
                    </p>
                  )}
                </>
              )}

              {step === 5 && (
                <div className="space-y-4">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4 space-y-4"
                  >
                    {[
                      {
                        delay: 0.05,
                        label: 'Háztartás',
                        value: householdName.trim(),
                        icon: Home,
                      },
                      {
                        delay: 0.1,
                        label: 'Pénzügyi modell',
                        value: financialModel ? financialModelLabel(financialModel) : '—',
                        icon: Wallet,
                      },
                      {
                        delay: 0.15,
                        label: 'Modulok',
                        value: `${enabledModules.length} bekapcsolva`,
                        icon: Sparkles,
                      },
                      {
                        delay: 0.25,
                        label: 'Kategóriák',
                        value: modules.budget ? `${finalCategoryPreview.length} db` : '—',
                        icon: Check,
                      },
                    ].map((row) => (
                      <motion.div
                        key={row.label}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: row.delay, duration: 0.35 }}
                        className="flex items-center gap-3"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#EFEDFD] text-[#5748D6]">
                          <row.icon size={16} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                            {row.label}
                          </p>
                          <p className="text-sm font-semibold text-foreground truncate">{row.value}</p>
                        </div>
                        <Check size={16} className="text-primary shrink-0" />
                      </motion.div>
                    ))}

                    {modules.budget && finalCategoryPreview.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.35 }}
                        className="pt-2 border-t border-[#E6E3F2]"
                      >
                        <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82] mb-2">
                          Kategória előnézet
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {finalCategoryPreview.map((cat, i) => (
                            <motion.span
                              key={cat}
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: 0.4 + i * 0.03 }}
                              className="rounded-full border border-[#E6E3F2] bg-white px-[9px] py-[2px] text-xs font-bold text-[#6E6A82]"
                            >
                              {cat}
                            </motion.span>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </motion.div>

                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                    className="text-sm text-muted-foreground leading-relaxed text-center"
                  >
                    Készen álltok — a háztartás a válaszaitoknak megfelelően épül fel.
                  </motion.p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="shrink-0 border-t border-[#E6E3F2] bg-white px-[22px] py-3.5 max-sm:px-4 max-sm:pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={step === 0 || saving}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft size={14} />
              Vissza
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground"
              disabled={saving}
              onClick={() => setSkipModalOpen(true)}
            >
              Később beállítom
            </Button>
          </div>
          {step < STEP_TITLES.length - 1 ? (
            <Button type="button" disabled={!canNext() || saving} onClick={goNext}>
              Tovább
              <ArrowRight size={14} />
            </Button>
          ) : (
            <Button type="button" loading={saving} disabled={saving || !canNext()} onClick={() => void handleFinish()}>
              <Sparkles size={14} />
              Háztartás indítása
            </Button>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={skipModalOpen}
        onClose={() => !saving && setSkipModalOpen(false)}
        onConfirm={handleSkip}
        title="Beállítás későbbre halasztása?"
        message="Az alap funkciók azonnal használhatók lesznek. A modulokat, kategóriákat és egyéb részleteket később is beállíthatod a Beállításokban."
        confirmText="Igen, később"
        cancelText="Folytatom a varázslót"
        type="info"
        overlayZIndex={700}
        confirmLoading={saving}
      />
    </div>
  );
}
