'use client';

import {
  Coins,
  Droplets,
  FolderTree,
  Gauge,
  HandCoins,
  Home,
  Eye,
  Lightbulb,
  Lock,
  PiggyBank,
  Plus,
  Save,
  Shield,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BusinessOptionsEditor } from '@/components/settings/modules-tab/editors/BusinessOptionsEditor';
import { BudgetCategoryColorsEditor } from '@/components/settings/modules-tab/editors/BudgetCategoryColorsEditor';
import { BudgetSettingsEditor } from '@/components/settings/modules-tab/editors/BudgetSettingsEditor';
import { BusinessTaxSettingsEditor } from '@/components/settings/modules-tab/editors/BusinessTaxSettingsEditor';
import { DashboardSettingsEditor } from '@/components/settings/modules-tab/editors/DashboardSettingsEditor';
import { DebtsSettingsEditor } from '@/components/settings/modules-tab/editors/DebtsSettingsEditor';
import { MetersSettingsEditor } from '@/components/settings/modules-tab/editors/MetersSettingsEditor';
import { SavingsSettingsEditor } from '@/components/settings/modules-tab/editors/SavingsSettingsEditor';
import { UtilitiesSettingsEditor } from '@/components/settings/modules-tab/editors/UtilitiesSettingsEditor';
import { UtilityTemplatesEditor } from '@/components/settings/modules-tab/editors/UtilityTemplatesEditor';
import { SplitParticipantsEditor } from '@/components/utilities/split-participants-editor';
import { UtilityServicesSettings } from '@/components/settings/modules-tab/utility-services-settings';
import { utilitiesCalculations } from '@/calculations/utilities';
import {
  deriveLegacyPartner,
  equalSplit,
  participantToSetting,
  type SplitParticipant,
} from '@/calculations/utility-split';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { FormField } from '@/components/ui/FormField';
import { HELP } from '@/config/help';
import { formatDisplayName } from '@/utils/person-name';
import { blockModuleEnable } from '@/helpers/module-tier-gate';
import { canAccessModuleByTier, showTierBadgeForModule } from '@/helpers/check-access';
import type { ModuleId } from '@/helpers/module-access';
import { useAuthStore } from '@/stores/useAuthStore';
import { householdClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import type { HouseholdProfile } from '@/types';

import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { InsightBanner, StatusPill } from '@/components/design';
import { useTierFeature } from '@/components/subscription/TierFeatureGate';
import { TierFeatureSwitchRow } from '@/components/subscription/TierFeatureSwitchRow';
import { ModuleFeatureCard } from '@/components/settings/blocks/module-feature-card';
import { SettingsCollapsibleSection } from '@/components/settings/blocks/settings-collapsible-section';
import { SettingsDivider } from '@/components/settings/blocks/settings-divider';
import { SettingsSectionHeading } from '@/components/settings/blocks/settings-section-heading';
import { CategoryTag } from '@/components/settings/chips/category-tag';

import { resolveBusinessSettings } from '@/settings/business';
import { budgetSettingsForApi, resolveBudgetSettings, resolveCategoryColor } from '@/settings/budget';
import { resolveDashboardSettings } from '@/settings/dashboard';
import { resolveUtilityTemplates } from '@/config/utility-templates';
import { resolveSavingsSettings, savingsSettingsForApi } from '@/settings/savings';
import { debtsSettingsForApi, resolveDebtsSettings } from '@/settings/debts';
import { pocketMoneySettingsForApi, resolvePocketMoneySettings } from '@/settings/pocket-money';
import { PocketMoneySettingsEditor } from '@/components/settings/modules-tab/editors/PocketMoneySettingsEditor';
import { PocketMoneyInterestSettingsEditor } from '@/components/settings/modules-tab/editors/PocketMoneyInterestSettingsEditor';
import { insuranceSettingsForApi, resolveInsuranceSettings } from '@/settings/insurance';
import { rentalSettingsForApi, resolveRentalSettings } from '@/settings/rental';
import { RentalSettingsEditor } from '@/components/settings/modules-tab/editors/RentalSettingsEditor';
import { NativeSelect } from '@/components/ui/native-select';
import { InsuranceSettingsEditor } from '@/components/settings/modules-tab/editors/InsuranceSettingsEditor';
import { metersSettingsForApi, resolveMetersSettings } from '@/settings/meters';
import {
  resolveUtilitiesSettings,
  utilitiesSettingsForApi,
  validateUtilitySplitSettings,
} from '@/settings/utilities';
import { featureEnableAllowed, moduleEnableAllowed } from '@/helpers/module-tier-gate';
import { canUseFeature } from '@/helpers/check-access';
import {
  isModuleComingSoonForDisplay,
  isPlatformModulePreviewForAdminDisplay,
} from '@/config/platform-modules';
import { isPlatformAdmin } from '@/config/platform-admin';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import type { ShopifySyncSchedule } from '@/settings/business';

export function SettingsModulesTab() {
  const { user } = useAuthStore();
  const householdCats = user?.household?.categories ?? [];
  const [categories, setCategories] = useState<string[]>(householdCats);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const isAdmin = user?.role === 'admin';
  const router = useRouter();
  const searchParams = useSearchParams();
  const platformAdmin = isPlatformAdmin(user);
  const previewAsRegularUser = platformAdmin && searchParams.get('previewModuleRelease') === '1';

  const setPreviewAsRegularUser = (next: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', 'modules');
    if (next) {
      params.set('previewModuleRelease', '1');
    } else {
      params.delete('previewModuleRelease');
    }
    router.replace(`/settings?${params.toString()}`, { scroll: false });
  };
  const { allowed: shopifyAllowed } = useTierFeature('shopify_import');
  const { allowed: woocommerceAllowed } = useTierFeature('woocommerce_import');
  const { allowed: unasAllowed } = useTierFeature('unas_import');
  const { allowed: sumupAllowed } = useTierFeature('sumup_import');
  const shopifyPlatformEnabled = isPlatformFeatureEnabled(user, 'enable_shopify_import');
  const woocommercePlatformEnabled = isPlatformFeatureEnabled(user, 'enable_woocommerce_import');
  const unasPlatformEnabled = isPlatformFeatureEnabled(user, 'enable_unas_import');

  const [budgetEnabled, setBudgetEnabled] = useState(false);
  const [savingsEnabled, setSavingsEnabled] = useState(false);
  const [debtsEnabled, setDebtsEnabled] = useState(false);
  const [utilitiesEnabled, setUtilitiesEnabled] = useState(false);
  const [metersEnabled, setMetersEnabled] = useState(false);
  const [businessEnabled, setBusinessEnabled] = useState(false);
  const [pocketMoneyEnabled, setPocketMoneyEnabled] = useState(false);
  const [insuranceEnabled, setInsuranceEnabled] = useState(false);
  const [rentalEnabled, setRentalEnabled] = useState(false);
  const [receivablesEnabled, setReceivablesEnabled] = useState(false);

  const [businessName, setBusinessName] = useState('');
  const [shopifyImportEnabled, setShopifyImportEnabled] = useState(false);
  const [shopifyShopUrl, setShopifyShopUrl] = useState('');
  const [shopifyAccessToken, setShopifyAccessToken] = useState('');
  const [woocommerceImportEnabled, setWoocommerceImportEnabled] = useState(false);
  const [woocommerceShopUrl, setWoocommerceShopUrl] = useState('');
  const [woocommerceConsumerKey, setWoocommerceConsumerKey] = useState('');
  const [woocommerceConsumerSecret, setWoocommerceConsumerSecret] = useState('');
  const [unasImportEnabled, setUnasImportEnabled] = useState(false);
  const [unasShopId, setUnasShopId] = useState('');
  const [unasApiKey, setUnasApiKey] = useState('');
  const [sumupImportEnabled, setSumupImportEnabled] = useState(false);
  const [sumupMerchantCode, setSumupMerchantCode] = useState('');
  const [sumupApiKey, setSumupApiKey] = useState('');
  const [utilitySplitEnabled, setUtilitySplitEnabled] = useState(false);
  const [utilitySplitPartnerId, setUtilitySplitPartnerId] = useState<number | null>(null);
  const [splitParticipants, setSplitParticipants] = useState<SplitParticipant[]>([]);

  const [businessSettings, setBusinessSettings] = useState(() => resolveBusinessSettings(null));
  const [utilityTemplates, setUtilityTemplates] = useState(() => resolveUtilityTemplates(null));
  const [savingsSettings, setSavingsSettings] = useState(() => resolveSavingsSettings(null));
  const [debtsSettings, setDebtsSettings] = useState(() => resolveDebtsSettings(null));
  const [pocketMoneySettings, setPocketMoneySettings] = useState(() => resolvePocketMoneySettings(null));
  const [insuranceSettings, setInsuranceSettings] = useState(() => resolveInsuranceSettings(null));
  const [rentalSettings, setRentalSettings] = useState(() => resolveRentalSettings(null));
  const [metersSettings, setMetersSettings] = useState(() => resolveMetersSettings(null));
  const [budgetSettings, setBudgetSettings] = useState(() => resolveBudgetSettings(null));
  const [utilitiesSettings, setUtilitiesSettings] = useState(() => resolveUtilitiesSettings(null));
  const [dashboardSettings, setDashboardSettings] = useState(() => resolveDashboardSettings(null));

  const [isBudgetSaving, setIsBudgetSaving] = useState(false);
  const [isDashboardSaving, setIsDashboardSaving] = useState(false);
  const [isSavingsSaving, setIsSavingsSaving] = useState(false);
  const [isDebtsSaving, setIsDebtsSaving] = useState(false);
  const [isUtilitiesSaving, setIsUtilitiesSaving] = useState(false);
  const [isMetersSaving, setIsMetersSaving] = useState(false);
  const [isBusinessSaving, setIsBusinessSaving] = useState(false);
  const [isPocketMoneySaving, setIsPocketMoneySaving] = useState(false);
  const [isInsuranceSaving, setIsInsuranceSaving] = useState(false);
  const [isRentalSaving, setIsRentalSaving] = useState(false);
  const [isReceivablesSaving, setIsReceivablesSaving] = useState(false);
  const [newCat, setNewCat] = useState('');

  useEffect(() => {
    if (user?.household) {
      const h = user.household;
      setBudgetEnabled(h.budget_enabled ?? h.budget_enabled ?? false);
      setSavingsEnabled(h.savings_enabled ?? h.savings_enabled ?? false);
      setDebtsEnabled(h.debts_enabled ?? h.debts_enabled ?? false);
      setUtilitiesEnabled(h.utilities_enabled ?? h.utilities_enabled ?? false);
      setMetersEnabled(h.meters_enabled ?? h.meters_enabled ?? false);
      setBusinessEnabled(h.business_enabled ?? h.business_enabled ?? false);
      setPocketMoneyEnabled(
        Boolean(h.pocket_money_enabled ?? (h as { pocketMoneyEnabled?: boolean }).pocketMoneyEnabled),
      );
      setInsuranceEnabled(h.insurance_enabled ?? false);
      setRentalEnabled(h.rental_enabled ?? false);
      setReceivablesEnabled(h.receivables_enabled ?? false);
      setBusinessName(h.business_name ?? h.business_name ?? '');

      const rawShopify = h.shopify_import_enabled ?? false;
      setShopifyImportEnabled(rawShopify && canUseFeature(user, 'shopify_import') && isPlatformFeatureEnabled(user, 'enable_shopify_import'));
      setShopifyShopUrl(h.shopify_shop_url ?? '');

      const rawWoocommerce = h.woocommerce_import_enabled ?? false;
      setWoocommerceImportEnabled(
        rawWoocommerce && canUseFeature(user, 'woocommerce_import') && isPlatformFeatureEnabled(user, 'enable_woocommerce_import'),
      );
      setWoocommerceShopUrl(h.woocommerce_shop_url ?? '');

      const rawUnas = h.unas_import_enabled ?? false;
      setUnasImportEnabled(
        rawUnas && canUseFeature(user, 'unas_import') && isPlatformFeatureEnabled(user, 'enable_unas_import'),
      );
      setUnasShopId(h.unas_shop_id ?? '');
      setSumupImportEnabled(Boolean(h.sumup_import_enabled) && canUseFeature(user, 'sumup_import'));
      setSumupMerchantCode(h.sumup_merchant_code ?? '');
      const rawUtility = h.utility_split_enabled ?? h.utility_split_enabled ?? false;
      setUtilitySplitEnabled(rawUtility && canUseFeature(user, 'utility_split'));
      setUtilitySplitPartnerId(h.utility_split_partner_id ?? h.utility_split_partner_id ?? null);
      setSplitParticipants(
        utilitiesCalculations.resolveDefaultParticipants(h) ??
          equalSplit((h.users ?? []).slice(0, 2).map((u) => Number(u.id))),
      );

      setBusinessSettings(resolveBusinessSettings(h));
      setUtilityTemplates(resolveUtilityTemplates(h));
      setSavingsSettings(resolveSavingsSettings(h));
      setDebtsSettings(resolveDebtsSettings(h));
      setPocketMoneySettings(resolvePocketMoneySettings(h));
      setInsuranceSettings(resolveInsuranceSettings(h));
      setMetersSettings(resolveMetersSettings(h));
      setBudgetSettings(resolveBudgetSettings(h));
      setUtilitiesSettings(resolveUtilitiesSettings(h));
      setDashboardSettings(resolveDashboardSettings(h));
      setCategories(h.categories ?? []);
    }
  }, [user]);

  const addCategory = async (cat: string) => {
    const trimmed = cat.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      addNotification('Ez a kategória már létezik.', 'error');
      return;
    }
    const updated = [...categories, trimmed];
    try {
      const res = await householdClient.updateCategories(updated);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      const saved = res[1].categories ?? updated;
      setCategories(saved);
      useAuthStore.getState().patchHousehold({ categories: saved });
      addNotification(`„${trimmed}” kategória hozzáadva.`, 'success');
    } catch {
      addNotification('A kategória hozzáadása nem sikerült.', 'error');
    }
  };

  const applySavedHousehold = async (
    res: Awaited<ReturnType<typeof householdClient.update>>,
  ) => {
    if (!res || res[0] !== StatusCodes.Http200) throw new Error();
    useAuthStore.getState().patchHousehold(res[1] as Partial<HouseholdProfile>);
    await useAuthStore.getState().fetchMe();
  };

  const deleteCategory = async (cat: string) => {
    const updated = categories.filter((c: string) => c !== cat);
    try {
      const res = await householdClient.updateCategories(updated);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      const saved = res[1].categories ?? updated;
      setCategories(saved);
      useAuthStore.getState().patchHousehold({ categories: saved });
      addNotification(`„${cat}” kategória törölve.`, 'success');
    } catch {
      addNotification('A kategória törlése nem sikerült.', 'error');
    }
  };

  const handleModuleSave = async (key: string, enabled: boolean, setSaving: (v: boolean) => void, label: string) => {
    setSaving(true);
    try {
      await applySavedHousehold(await householdClient.update({ [key]: enabled }));
      addNotification(`${label} modul mentve.`, 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBudgetSave = async () => {
    setIsBudgetSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          budget_enabled: budgetEnabled,
          budget_settings: budgetSettingsForApi(budgetSettings),
        }),
      );
      addNotification('Költségvetés modul mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsBudgetSaving(false);
    }
  };

  const handleDashboardSave = async () => {
    setIsDashboardSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({ dashboard_settings: dashboardSettings }),
      );
      addNotification('Vezérlőpult beállítások mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsDashboardSaving(false);
    }
  };

  const hasShopifyToken = user?.household?.has_shopify_token ?? false;
  const hasWoocommerceCredentials = user?.household?.has_woocommerce_credentials ?? false;
  const hasUnasApiKey = user?.household?.has_unas_api_key ?? false;
  const hasSumupApiKey = user?.household?.has_sumup_api_key ?? false;

  const handleBusinessSave = async () => {
    if (businessEnabled && !moduleEnableAllowed(user, 'business')) {
      addNotification('A vállalkozás modul nem érhető el a jelenlegi csomagodban.', 'error');
      return;
    }
    if (businessEnabled && !businessName.trim()) {
      addNotification('A vállalkozás nevét kötelező megadni, ha a modul be van kapcsolva!', 'error');
      return;
    }
    if (businessEnabled && shopifyImportEnabled) {
      if (!featureEnableAllowed(user, 'shopify_import')) {
        addNotification('A Shopify import nem érhető el a jelenlegi csomagodban.', 'error');
        return;
      }
      if (!shopifyPlatformEnabled) {
        addNotification('A Shopify import platform szinten ki van kapcsolva.', 'error');
        return;
      }
      if (!shopifyShopUrl.trim()) {
        addNotification('A Shopify bolt URL-jét kötelező megadni!', 'error');
        return;
      }
      if (!hasShopifyToken && !shopifyAccessToken.trim()) {
        addNotification('Az Admin API tokent kötelező megadni az első mentésnél!', 'error');
        return;
      }
    }
    if (businessEnabled && woocommerceImportEnabled) {
      if (!featureEnableAllowed(user, 'woocommerce_import')) {
        addNotification('A WooCommerce import nem érhető el a jelenlegi csomagodban.', 'error');
        return;
      }
      if (!woocommercePlatformEnabled) {
        addNotification('A WooCommerce import platform szinten ki van kapcsolva.', 'error');
        return;
      }
      if (!woocommerceShopUrl.trim()) {
        addNotification('A WooCommerce bolt URL-jét kötelező megadni!', 'error');
        return;
      }
      if (!hasWoocommerceCredentials && (!woocommerceConsumerKey.trim() || !woocommerceConsumerSecret.trim())) {
        addNotification('A WooCommerce kulcsokat kötelező megadni az első mentésnél!', 'error');
        return;
      }
    }
    if (businessEnabled && unasImportEnabled) {
      if (!featureEnableAllowed(user, 'unas_import')) {
        addNotification('Az UNAS import nem érhető el a jelenlegi csomagodban.', 'error');
        return;
      }
      if (!unasPlatformEnabled) {
        addNotification('Az UNAS import platform szinten ki van kapcsolva.', 'error');
        return;
      }
      if (!unasShopId.trim()) {
        addNotification('Az UNAS bolt azonosítót kötelező megadni!', 'error');
        return;
      }
      if (!hasUnasApiKey && !unasApiKey.trim()) {
        addNotification('Az UNAS API kulcsot kötelező megadni az első mentésnél!', 'error');
        return;
      }
    }
    if (businessEnabled && sumupImportEnabled) {
      if (!featureEnableAllowed(user, 'sumup_import')) {
        addNotification('A SumUp import nem érhető el a jelenlegi csomagodban.', 'error');
        return;
      }
      if (!sumupMerchantCode.trim()) {
        addNotification('A SumUp Merchant kódot kötelező megadni!', 'error');
        return;
      }
      if (!hasSumupApiKey && !sumupApiKey.trim()) {
        addNotification('A SumUp API kulcsot kötelező megadni az első mentésnél!', 'error');
        return;
      }
    }
    setIsBusinessSaving(true);
    try {
      const payload: Record<string, unknown> = {
        business_enabled: businessEnabled,
        business_name: businessName,
        shopify_import_enabled: businessEnabled ? shopifyImportEnabled : false,
        woocommerce_import_enabled: businessEnabled ? woocommerceImportEnabled : false,
        unas_import_enabled: businessEnabled ? unasImportEnabled : false,
        sumup_import_enabled: businessEnabled ? sumupImportEnabled : false,
        business_settings: businessSettings,
      };
      if (businessEnabled && shopifyImportEnabled) payload.shopify_shop_url = shopifyShopUrl;
      if (shopifyAccessToken.trim()) payload.shopify_access_token = shopifyAccessToken.trim();
      if (businessEnabled && woocommerceImportEnabled) payload.woocommerce_shop_url = woocommerceShopUrl;
      if (woocommerceConsumerKey.trim()) payload.woocommerce_consumer_key = woocommerceConsumerKey.trim();
      if (woocommerceConsumerSecret.trim()) payload.woocommerce_consumer_secret = woocommerceConsumerSecret.trim();
      if (businessEnabled && unasImportEnabled) payload.unas_shop_id = unasShopId;
      if (unasApiKey.trim()) payload.unas_api_key = unasApiKey.trim();
      if (businessEnabled && sumupImportEnabled) payload.sumup_merchant_code = sumupMerchantCode.trim();
      if (sumupApiKey.trim()) payload.sumup_api_key = sumupApiKey.trim();

      await applySavedHousehold(await householdClient.update(payload));
      setShopifyAccessToken('');
      setWoocommerceConsumerKey('');
      setWoocommerceConsumerSecret('');
      setUnasApiKey('');
      setSumupApiKey('');
      addNotification('Vállalkozás modul mentve.', 'success');
    } catch {
      addNotification('A vállalkozás mentése nem sikerült.', 'error');
    } finally {
      setIsBusinessSaving(false);
    }
  };

  const handleSavingsSave = async () => {
    if (savingsEnabled && !moduleEnableAllowed(user, 'savings')) {
      addNotification('A megtakarítás modul nem érhető el a jelenlegi csomagodban.', 'error');
      return;
    }
    setIsSavingsSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          savings_enabled: savingsEnabled,
          savings_settings: savingsSettingsForApi(savingsSettings),
        }),
      );
      addNotification('Megtakarítás modul mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsSavingsSaving(false);
    }
  };

  const handleInsuranceSave = async () => {
    if (insuranceEnabled && !moduleEnableAllowed(user, 'insurance')) {
      addNotification('A biztosítások modul nem érhető el.', 'error');
      return;
    }
    setIsInsuranceSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          insurance_enabled: insuranceEnabled,
          insurance_settings: insuranceSettingsForApi(insuranceSettings),
        }),
      );
      addNotification('Biztosítások modul mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsInsuranceSaving(false);
    }
  };

  const handleRentalSave = async () => {
    if (rentalEnabled && !moduleEnableAllowed(user, 'rental')) {
      addNotification('A bérbeadás modul nem érhető el.', 'error');
      return;
    }
    setIsRentalSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          rental_enabled: rentalEnabled,
          rental_settings: rentalSettingsForApi(rentalSettings),
        }),
      );
      addNotification('Bérbeadás modul mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsRentalSaving(false);
    }
  };

  const handlePocketMoneySave = async () => {
    if (pocketMoneyEnabled && !moduleEnableAllowed(user, 'pocket_money')) {
      addNotification('A zsebpénz modul nem érhető el.', 'error');
      return;
    }
    setIsPocketMoneySaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          pocket_money_enabled: pocketMoneyEnabled,
          pocket_money_settings: pocketMoneySettingsForApi(pocketMoneySettings),
        }),
      );
      addNotification('Zsebpénz modul mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsPocketMoneySaving(false);
    }
  };

  const handleDebtsSave = async () => {
    if (debtsEnabled && !moduleEnableAllowed(user, 'debts')) {
      addNotification('A tartozások modul nem érhető el.', 'error');
      return;
    }
    setIsDebtsSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          debts_enabled: debtsEnabled,
          debts_settings: debtsSettingsForApi(debtsSettings),
        }),
      );
      addNotification('Tartozások modul mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsDebtsSaving(false);
    }
  };

  const handleMetersSave = async () => {
    setIsMetersSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          meters_enabled: metersEnabled,
          meters_settings: metersSettingsForApi(metersSettings),
        }),
      );
      addNotification('Óra beállítások mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsMetersSaving(false);
    }
  };

  const handleUtilitiesSave = async () => {
    if (utilitiesEnabled && utilitySplitEnabled && !featureEnableAllowed(user, 'utility_split')) {
      addNotification('A rezsi megosztás nem érhető el.', 'error');
      return;
    }
    const derivedPartner = deriveLegacyPartner(
      splitParticipants,
      user?.household?.users ?? [],
      utilitySplitPartnerId,
    );
    if (utilitiesEnabled) {
      const splitError = validateUtilitySplitSettings({
        splitEnabled: utilitySplitEnabled,
        partnerId: derivedPartner.partnerId,
        partnerSharePercent: derivedPartner.partnerSharePercent,
        participantCount: utilitySplitEnabled ? splitParticipants.length : undefined,
        participants: utilitySplitEnabled ? splitParticipants : undefined,
        members: (user?.household?.users ?? []).map((u) => ({
          id: Number(u.id),
          role: u.role,
        })),
      });
      if (splitError) {
        addNotification(splitError, 'error');
        return;
      }
    }
    setIsUtilitiesSaving(true);
    try {
      await applySavedHousehold(
        await householdClient.update({
          utilities_enabled: utilitiesEnabled,
          utility_split_enabled: utilitiesEnabled ? utilitySplitEnabled : false,
          // Legacy single-partner fields stay in sync, derived from
          // the participant list (the partial participant, if any).
          utility_split_partner_id:
            utilitiesEnabled && utilitySplitEnabled ? derivedPartner.partnerId : null,
          utilities_settings: utilitiesSettingsForApi({
            ...utilitiesSettings,
            partner_share_percent: utilitySplitEnabled
              ? derivedPartner.partnerSharePercent
              : utilitiesSettings.partner_share_percent,
            split_participants: utilitySplitEnabled
              ? splitParticipants.map(participantToSetting)
              : utilitiesSettings.split_participants,
          }),
          utility_templates: utilityTemplates.filter((t) => t.type.trim()),
        }),
      );
      addNotification('Számla beállítások mentve.', 'success');
    } catch {
      addNotification('A mentés nem sikerült.', 'error');
    } finally {
      setIsUtilitiesSaving(false);
    }
  };

  const utilityMembers = (user?.household?.users ?? []).map((u) => ({
    id: Number(u.id),
    name: formatDisplayName(u.first_name, u.last_name) || 'Családtag',
    role: u.role,
  }));
  const derivedPartnerSharePercent = deriveLegacyPartner(
    splitParticipants,
    user?.household?.users ?? [],
    utilitySplitPartnerId,
  ).partnerSharePercent;

  const moduleCardProps = (moduleId: ModuleId, enabled: boolean, setter: (value: boolean) => void) => {
    const allowed = canAccessModuleByTier(user, moduleId);
    const badgeTier = showTierBadgeForModule(user, moduleId);
    const comingSoon = isModuleComingSoonForDisplay(user, moduleId, previewAsRegularUser);
    const platformPreview = isPlatformModulePreviewForAdminDisplay(user, moduleId, previewAsRegularUser);

    return {
      tierBadge: badgeTier === 'premium' ? ('premium' as const) : badgeTier === 'pro' ? ('pro' as const) : null,
      comingSoon,
      platformPreview,
      onToggle: (next: boolean) => {
        if (comingSoon) return;
        if (blockModuleEnable(user, moduleId, next)) return;
        setter(next);
      },
      tierLocked: enabled && !allowed && !comingSoon,
    };
  };

  const savingsProps = moduleCardProps('savings', savingsEnabled, setSavingsEnabled);
  const debtsProps = moduleCardProps('debts', debtsEnabled, setDebtsEnabled);
  const utilitiesProps = moduleCardProps('utilities', utilitiesEnabled, setUtilitiesEnabled);
  const metersProps = moduleCardProps('meters', metersEnabled, setMetersEnabled);
  const businessProps = moduleCardProps('business', businessEnabled, setBusinessEnabled);
  const pocketMoneyProps = moduleCardProps('pocket_money', pocketMoneyEnabled, setPocketMoneyEnabled);
  const insuranceProps = moduleCardProps('insurance', insuranceEnabled, setInsuranceEnabled);
  const rentalProps = moduleCardProps('rental', rentalEnabled, setRentalEnabled);
  const receivablesProps = moduleCardProps('receivables', receivablesEnabled, setReceivablesEnabled);

  return (
    <>
      <SettingsSectionHeading
        title="Modulok"
        description="Kapcsold be, amit használsz. Ki kapcsolva a modul rejtve marad a menüben, az oldal nem elérhető, a vezérlőpult sem mutat hozzá kapcsolódó adatot."
      />

      {platformAdmin ? (
        <InsightBanner tone={previewAsRegularUser ? 'warning' : 'info'} icon={Eye} title="Felhasználói előnézet">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-relaxed">
              {previewAsRegularUser ? (
                <>
                  Így látják a sima felhasználók a még ki nem adott modulokat — „Hamarosan” badge, nincs kapcsoló. A
                  modulok továbbra is használhatók neked, ha kikapcsolod az előnézetet.
                </>
              ) : (
                <>
                  Lifetime adminként a ki nem adott moduloknál „Fejlesztés alatt” jelzést látsz. Bekapcsold az
                  előnézetet, hogy megnézd a felhasználói „Hamarosan” kártyát (előbb kapcsold ki a modult a{' '}
                  <Link href="/admin/modules" className="font-medium text-primary hover:underline">
                    Modul kiadás
                  </Link>{' '}
                  oldalon).
                </>
              )}
            </p>
            <label className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-[8px] border border-[#D9E2EF] bg-white px-3 py-2 text-sm font-medium cursor-pointer">
              <Switch
                checked={previewAsRegularUser}
                onCheckedChange={setPreviewAsRegularUser}
                aria-label="Felhasználói Hamarosan előnézet"
              />
              Hamarosan előnézet
            </label>
          </div>
        </InsightBanner>
      ) : null}

      {!platformAdmin ? (
        <InsightBanner tone="info" icon={Lightbulb} title="Hiányzik valami?">
          Ha olyan funkcióra lenne szükséged, ami megkönnyítené az otthoni költségvetés kezelését,{' '}
          <Link href="/feedback" className="font-medium text-primary hover:underline">
            jelezd a visszajelzésben
          </Link>
          — szívesen megnézzük, mit érdemes beépíteni.
        </InsightBanner>
      ) : null}

      {!isAdmin && (
        <InsightBanner tone="info" icon={ShieldAlert} title="Csak megtekintés">
          A modulokat csak az adminisztrátor kapcsolhatja ki vagy be, és szerkesztheti a beállításaikat.
        </InsightBanner>
      )}

      {isAdmin && (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          <ModuleFeatureCard
            title="Költségvetés"
            description="Havi bevételek, kiadások és kategóriák — a pénzügyi alapmodul."
            enabled={budgetEnabled}
            onToggle={(next) => setBudgetEnabled(next)}
            icon={<Wallet size={22} strokeWidth={2} />}
            iconClassName="bg-[#E7F6EE] text-[#177A4C] border border-[#D9E2EF]"
            footer={
              <Button type="button" onClick={() => void handleBudgetSave()} loading={isBudgetSaving} disabled={isBudgetSaving}>
                <Save size={13} />
                {isBudgetSaving ? 'Mentés…' : 'Költségvetés mentése'}
              </Button>
            }
          >
            <SettingsCollapsibleSection title="Költségvetés beállítások" description="Alap pénznem, havi másolás, kimaradt bevétel." defaultOpen>
              <BudgetSettingsEditor value={budgetSettings} onChange={setBudgetSettings} />
            </SettingsCollapsibleSection>

            <SettingsCollapsibleSection title="Kategóriák" description="Költségkategóriák és színeik.">
            <p className="text-sm text-[#5A6B84] leading-relaxed">
              A költségvetésben használt címkék — strukturálják a kiadásokat és bevételeket.
            </p>
            <BudgetCategoryColorsEditor
              value={budgetSettings}
              onChange={setBudgetSettings}
              categories={categories}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newCat.trim()) {
                  addCategory(newCat.trim());
                  setNewCat('');
                }
              }}
              className="flex flex-col gap-2 sm:flex-row sm:items-end rounded-[10px] border border-dashed border-[#D9E2EF] bg-[#E3EEF9]/60 p-4"
            >
              <div className="flex-1">
                <FormField label="Új kategória" info={HELP.settings.categoryName}>
                  <Input
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value)}
                    placeholder="pl. Élelmiszer, Rezsi, Autó…"
                    className="w-full bg-white"
                  />
                </FormField>
              </div>
              <Button type="submit" className="shrink-0 sm:mb-0.5" disabled={!newCat.trim()}>
                <Plus size={13} /> Hozzáadás
              </Button>
            </form>
            {categories.length === 0 ? (
              <InsightBanner tone="info" icon={FolderTree} title="Még nincs kategória">
                Adj hozzá kategóriákat a költségvetésed strukturálásához — pl. Élelmiszer, Rezsi, Szórakozás.
              </InsightBanner>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {categories.map((cat: string) => (
                  <CategoryTag
                    key={cat}
                    name={cat}
                    color={resolveCategoryColor(cat, budgetSettings)}
                    onDelete={() =>
                      requestDelete({
                        title: 'Kategória törlése',
                        message: `Biztosan törlöd a „${cat}" kategóriát? A meglévő tételek nem törlődnek.`,
                        onConfirm: () => deleteCategory(cat),
                      })
                    }
                  />
                ))}
              </div>
            )}
            </SettingsCollapsibleSection>
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Megtakarítás"
            description="Széf, bankszámlák és befektetések külön modulban."
            enabled={savingsEnabled}
            tierBadge={savingsProps.tierBadge}
            comingSoon={savingsProps.comingSoon}
            platformPreview={savingsProps.platformPreview}
            onToggle={savingsProps.onToggle}
            icon={<PiggyBank size={22} strokeWidth={2} />}
            iconClassName="bg-[#E3EEF9] text-[#125E9F] border border-[#D9E2EF]"
            footer={
              <Button type="button" onClick={() => void handleSavingsSave()} loading={isSavingsSaving} disabled={isSavingsSaving}>
                <Save size={13} />
                {isSavingsSaving ? 'Mentés…' : 'Megtakarítás mentése'}
              </Button>
            }
          >
            {savingsProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része. Kapcsold ki, vagy válts magasabb csomagra a mentéshez.
              </InsightBanner>
            ) : null}
            <SettingsCollapsibleSection title="Megtakarítás beállítások" description="Tulajdonosok, pénznemek, számlák." defaultOpen>
              <SavingsSettingsEditor value={savingsSettings} onChange={setSavingsSettings} />
            </SettingsCollapsibleSection>
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Tartozások"
            description="Hitelek, kölcsönök és visszafizetési tervek."
            enabled={debtsEnabled}
            tierBadge={debtsProps.tierBadge}
            comingSoon={debtsProps.comingSoon}
            platformPreview={debtsProps.platformPreview}
            onToggle={debtsProps.onToggle}
            icon={<TrendingDown size={22} strokeWidth={2} />}
            iconClassName="bg-[#FDEBEC] text-[#B42332] border border-[#D9E2EF]"
            footer={
              <Button type="button" onClick={() => void handleDebtsSave()} loading={isDebtsSaving} disabled={isDebtsSaving}>
                <Save size={13} />
                {isDebtsSaving ? 'Mentés…' : 'Tartozások mentése'}
              </Button>
            }
          >
            {debtsProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része. Kapcsold ki, vagy válts magasabb csomagra a mentéshez.
              </InsightBanner>
            ) : null}
            <SettingsCollapsibleSection title="Tartozás beállítások" description="Stratégia, kamat, emlékeztetők.">
              <DebtsSettingsEditor value={debtsSettings} onChange={setDebtsSettings} />
            </SettingsCollapsibleSection>
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Rezsi és közművek — számlák"
            description="Számlák, megosztás, sablonok, szolgáltatások és AI ügynök egy oldalon."
            enabled={utilitiesEnabled}
            tierBadge={utilitiesProps.tierBadge}
            comingSoon={utilitiesProps.comingSoon}
            platformPreview={utilitiesProps.platformPreview}
            onToggle={utilitiesProps.onToggle}
            icon={<Droplets size={22} strokeWidth={2} />}
            iconClassName="bg-[#E8F1FC] text-[#1F5FA8] border border-[#D9E2EF]"
            footer={
              <Button type="button" onClick={() => void handleUtilitiesSave()} loading={isUtilitiesSaving} disabled={isUtilitiesSaving}>
                <Save size={13} />
                {isUtilitiesSaving ? 'Mentés…' : 'Számlák mentése'}
              </Button>
            }
          >
            {utilitiesProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része. Kapcsold ki, vagy válts magasabb csomagra a mentéshez.
              </InsightBanner>
            ) : null}

            <SettingsCollapsibleSection
              title="Szolgáltatások, tarifa és AI"
              description="Összekötés órákkal és számlákkal, időjárási hely, AI-keret."
            >
              <UtilityServicesSettings />
            </SettingsCollapsibleSection>

            <SettingsCollapsibleSection title="Rezsi megosztás" description="Közös számlák elszámolása a résztvevők között.">
              <div className="space-y-4">
                <TierFeatureSwitchRow
                  feature="utility_split"
                  featureLabel="Rezsi megosztás"
                  title="Rezsi megosztás"
                  description="Közös számlák elszámolása a résztvevők között, saját százalékkal."
                  checked={utilitySplitEnabled}
                  onCheckedChange={setUtilitySplitEnabled}
                  disabled={!utilitiesEnabled}
                />
                {utilitySplitEnabled && utilitiesEnabled ? (
                  <>
                    <p className="text-[13px] leading-relaxed text-[#5A6B84]">
                      {HELP.settings.splitPartner} Új közös számlánál ez az alaparány jön
                      be, számlánként felülírható. Egy csúszka mozgatásakor a többiek aránya
                      magától igazodik, az összesen mindig 100%, így a mentést sosem akadályozza
                      az összeg. Résztvevő lehet egy személy, vagy egy csoport is (például a
                      közös kasszán lévők együtt): a csoport egy résztvevőként szerepel, a
                      tagjai között nincs külön elszámolás. Az alaparány módosítása csak az
                      ezután felvett számlákra vonatkozik, a régi számlák változatlanul
                      számolnak.
                    </p>
                    {utilityMembers.length < 2 ? (
                      <p className="rounded-[10px] border border-[#F0D9AE] bg-[#FDF0DC] px-3 py-2.5 text-xs text-[#9A5F04]">
                        Nincs elég tag a megosztáshoz. Először hozz létre egy családtagot a
                        Háztartás fülön.
                      </p>
                    ) : (
                      <SplitParticipantsEditor
                        participants={splitParticipants}
                        members={utilityMembers}
                        onChange={setSplitParticipants}
                        minParticipants={2}
                      />
                    )}
                  </>
                ) : null}
              </div>
            </SettingsCollapsibleSection>

            <SettingsCollapsibleSection title="Számla beállítások" description="Másolás, elszámolás javaslat.">
              <UtilitiesSettingsEditor
                value={utilitiesSettings}
                onChange={setUtilitiesSettings}
                members={user?.household?.users ?? []}
              />
            </SettingsCollapsibleSection>

            <SettingsCollapsibleSection
              title="Számla sablon tételek"
              description="Rendszeres sorok — a Rezsi és közművek oldalon egy kattintással betölthetők."
            >
              <UtilityTemplatesEditor
                value={utilityTemplates}
                onChange={setUtilityTemplates}
                isAdmin={isAdmin}
                partnerSharePercent={derivedPartnerSharePercent}
              />
            </SettingsCollapsibleSection>
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Rezsi és közművek — órák"
            description="Óraállások és fogyasztás ugyanazon az oldalon, mint a számlák."
            enabled={metersEnabled}
            tierBadge={metersProps.tierBadge}
            comingSoon={metersProps.comingSoon}
            platformPreview={metersProps.platformPreview}
            onToggle={metersProps.onToggle}
            icon={<Gauge size={22} strokeWidth={2} />}
            iconClassName="bg-[#FDF0DC] text-[#9A5F04] border border-[#F2DCAE]"
            footer={
              <Button type="button" onClick={() => void handleMetersSave()} loading={isMetersSaving} disabled={isMetersSaving}>
                <Save size={13} />
                {isMetersSaving ? 'Mentés…' : 'Órák mentése'}
              </Button>
            }
          >
            {metersProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része. Kapcsold ki, vagy válts magasabb csomagra a mentéshez.
              </InsightBanner>
            ) : null}
            <SettingsCollapsibleSection title="Alapbeállítások" description="Alap helyszín és mértékegységek.">
              <MetersSettingsEditor value={metersSettings} onChange={setMetersSettings} section="general" />
            </SettingsCollapsibleSection>
            <SettingsCollapsibleSection title="Óra sablonok" description="Gyors új mérőóra a Rezsi és közművek oldalon.">
              <MetersSettingsEditor value={metersSettings} onChange={setMetersSettings} section="templates" />
            </SettingsCollapsibleSection>
            <SettingsCollapsibleSection
              title="Helyszín csoportok"
              description="Otthon, nyaraló — csoportos megjelenítés az óráknál."
            >
              <MetersSettingsEditor value={metersSettings} onChange={setMetersSettings} section="locations" />
            </SettingsCollapsibleSection>
            <SettingsCollapsibleSection title="Emlékeztetők és riasztások" description="Leolvasás, fogyasztás, vezérlőpult.">
              <MetersSettingsEditor value={metersSettings} onChange={setMetersSettings} section="alerts" />
            </SettingsCollapsibleSection>
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Vállalkozás"
            description="Rendelések nyilvántartása, csatornák és fizetési módok — Shopify import opcionálisan."
            enabled={businessEnabled}
            tierBadge={businessProps.tierBadge}
            comingSoon={businessProps.comingSoon}
            platformPreview={businessProps.platformPreview}
            onToggle={businessProps.onToggle}
            icon={<TrendingUp size={22} strokeWidth={2} />}
            iconClassName="bg-[#E7F6EE] text-[#177A4C] border border-[#D9E2EF]"
            footer={
              <Button type="button" onClick={() => void handleBusinessSave()} loading={isBusinessSaving} disabled={isBusinessSaving}>
                <Save size={13} />
                {isBusinessSaving ? 'Mentés…' : 'Vállalkozás mentése'}
              </Button>
            }
          >
            {businessProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Premium csomag része. Kapcsold ki, vagy válts magasabb csomagra a mentéshez.
              </InsightBanner>
            ) : null}

            <SettingsCollapsibleSection
              title="Alap adatok"
              description="Megjelenő név a rendeléslistában és az irányítópulton."
              defaultOpen
            >
              <FormField label="Megjelenő név" info={HELP.settings.businessName}>
                <Input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Pl. vállalkozás vagy webshop neve"
                />
              </FormField>
            </SettingsCollapsibleSection>

            {shopifyPlatformEnabled ? (
              <SettingsCollapsibleSection
                title="Shopify import"
                description="Automatikus és manuális rendelés import — csak Shopify webshop esetén."
              >
                <TierFeatureSwitchRow
                  feature="shopify_import"
                  featureLabel="Shopify import"
                  title="Shopify import"
                  description="Ha Shopify webshopod van, importálhatod a rendeléseket. Kikapcsolva manuálisan rögzítheted őket."
                  checked={shopifyImportEnabled}
                  onCheckedChange={setShopifyImportEnabled}
                  disabled={!businessEnabled}
                />
                {shopifyImportEnabled && businessEnabled && shopifyAllowed ? (
                  <div className="grid grid-cols-1 gap-4 rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-4">
                    <FormField label="Shopify bolt URL" info={HELP.settings.shopifyUrl}>
                      <Input
                        value={shopifyShopUrl}
                        onChange={(e) => setShopifyShopUrl(e.target.value)}
                        placeholder="bolt-neve.myshopify.com"
                      />
                    </FormField>
                    <FormField
                      label="Admin API token"
                      info={HELP.settings.shopifyToken}
                      hint={
                        hasShopifyToken
                          ? 'Mentett token van — hagyd üresen, ha nem cseréled. Új token: shpat_ előtaggal.'
                          : 'Kötelező az első mentésnél. A token shpat_ karakterekkel kezdődik.'
                      }
                    >
                      <div className="relative">
                        <Lock
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5A6B84] pointer-events-none"
                        />
                        <Input
                          type="password"
                          className="pl-8 font-mono text-sm"
                          value={shopifyAccessToken}
                          onChange={(e) => setShopifyAccessToken(e.target.value)}
                          placeholder={
                            hasShopifyToken
                              ? 'Üresen hagyva: megtartjuk a mentett tokent'
                              : 'shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
                          }
                          autoComplete="new-password"
                          spellCheck={false}
                        />
                      </div>
                    </FormField>
                    <FormField
                      label="Automatikus szinkron"
                      info="A szerver 15 percenként ellenőrzi; az ütemezés szerint importál."
                      hint={
                        businessSettings.shopify_last_synced_at
                          ? `Utolsó szinkron: ${new Date(businessSettings.shopify_last_synced_at).toLocaleString('hu-HU')}`
                          : undefined
                      }
                    >
                      <NativeSelect
                        value={businessSettings.shopify_sync_schedule}
                        onChange={(e) =>
                          setBusinessSettings({
                            ...businessSettings,
                            shopify_sync_schedule: e.target.value as ShopifySyncSchedule,
                          })
                        }
                      >
                        <option value="off">Kikapcsolva</option>
                        <option value="hourly">Óránként</option>
                        <option value="every_6_hours">6 óránként</option>
                        <option value="daily">Naponta</option>
                      </NativeSelect>
                    </FormField>
                  </div>
                ) : null}
              </SettingsCollapsibleSection>
            ) : null}

            {woocommercePlatformEnabled ? (
              <SettingsCollapsibleSection
                title="WooCommerce import"
                description="WordPress / WooCommerce webshop rendelések importja."
              >
                <TierFeatureSwitchRow
                  feature="woocommerce_import"
                  featureLabel="WooCommerce import"
                  title="WooCommerce import"
                  description="WooCommerce REST API kulcsokkal. Platform adminban külön is engedélyezhető."
                  checked={woocommerceImportEnabled}
                  onCheckedChange={setWoocommerceImportEnabled}
                  disabled={!businessEnabled}
                />
                {woocommerceImportEnabled && businessEnabled && woocommerceAllowed ? (
                  <div className="grid grid-cols-1 gap-4 rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-4">
                    <FormField label="Bolt URL">
                      <Input
                        value={woocommerceShopUrl}
                        onChange={(e) => setWoocommerceShopUrl(e.target.value)}
                        placeholder="https://boltod.hu"
                      />
                    </FormField>
                    <FormField
                      label="Consumer key"
                      hint={hasWoocommerceCredentials ? 'Mentett kulcs van — hagyd üresen, ha nem cseréled.' : 'Kötelező az első mentésnél.'}
                    >
                      <Input
                        type="password"
                        className="font-mono text-sm"
                        value={woocommerceConsumerKey}
                        onChange={(e) => setWoocommerceConsumerKey(e.target.value)}
                        autoComplete="new-password"
                      />
                    </FormField>
                    <FormField label="Consumer secret">
                      <Input
                        type="password"
                        className="font-mono text-sm"
                        value={woocommerceConsumerSecret}
                        onChange={(e) => setWoocommerceConsumerSecret(e.target.value)}
                        autoComplete="new-password"
                      />
                    </FormField>
                  </div>
                ) : null}
              </SettingsCollapsibleSection>
            ) : null}

            {unasPlatformEnabled ? (
              <SettingsCollapsibleSection
                title="UNAS import"
                description="UNAS webshop rendelések importja."
              >
                <TierFeatureSwitchRow
                  feature="unas_import"
                  featureLabel="UNAS import"
                  title="UNAS import"
                  description="UNAS bolt azonosító és API kulcs szükséges."
                  checked={unasImportEnabled}
                  onCheckedChange={setUnasImportEnabled}
                  disabled={!businessEnabled}
                />
                {unasImportEnabled && businessEnabled && unasAllowed ? (
                  <div className="grid grid-cols-1 gap-4 rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-4">
                    <FormField label="Bolt azonosító">
                      <Input value={unasShopId} onChange={(e) => setUnasShopId(e.target.value)} placeholder="UNAS shop ID" />
                    </FormField>
                    <FormField
                      label="API kulcs"
                      hint={hasUnasApiKey ? 'Mentett kulcs van — hagyd üresen, ha nem cseréled.' : 'Kötelező az első mentésnél.'}
                    >
                      <Input
                        type="password"
                        className="font-mono text-sm"
                        value={unasApiKey}
                        onChange={(e) => setUnasApiKey(e.target.value)}
                        autoComplete="new-password"
                      />
                    </FormField>
                  </div>
                ) : null}
              </SettingsCollapsibleSection>
            ) : null}

            <SettingsCollapsibleSection
              title="SumUp könyvelési import"
              description="Havi tranzakció- és kifizetés-kimutatás a Dokumentumok fülre — kézi feltöltés mellett."
            >
              <TierFeatureSwitchRow
                feature="sumup_import"
                featureLabel="SumUp import"
                title="SumUp automatikus import"
                description="API kulccsal letölti a hónap SumUp adatait (tranzakciók XLS, kifizetések és jelentések PDF). A kézi feltöltés megmarad."
                checked={sumupImportEnabled}
                onCheckedChange={setSumupImportEnabled}
                disabled={!businessEnabled}
              />
              {sumupImportEnabled && businessEnabled && sumupAllowed ? (
                <div className="grid grid-cols-1 gap-4 rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9]/60 p-4">
                  <FormField label="Merchant kód" info={HELP.settings.sumupMerchantCode}>
                    <Input
                      value={sumupMerchantCode}
                      onChange={(e) => setSumupMerchantCode(e.target.value)}
                      placeholder="pl. MH4H92C7"
                      className="font-mono text-sm"
                    />
                  </FormField>
                  <FormField
                    label="API kulcs"
                    info={HELP.settings.sumupApiKey}
                    hint={hasSumupApiKey ? 'Mentett kulcs van — hagyd üresen, ha nem cseréled.' : 'Kötelező az első mentésnél.'}
                  >
                    <Input
                      type="password"
                      className="font-mono text-sm"
                      value={sumupApiKey}
                      onChange={(e) => setSumupApiKey(e.target.value)}
                      autoComplete="new-password"
                    />
                  </FormField>
                  <p className="text-xs text-[#5A6B84]">
                    {businessSettings.sumup_last_synced_at
                      ? `Utolsó SumUp import: ${new Date(businessSettings.sumup_last_synced_at).toLocaleString('hu-HU')}`
                      : 'Import: Vállalkozás → Dokumentumok → Importálás SumUp-ból.'}
                  </p>
                </div>
              ) : null}
            </SettingsCollapsibleSection>

            <SettingsCollapsibleSection
              title="Adózási beállítások"
              description="AAM, ÁFA, KATA, költséghányad — csak számlás/nyugtás bevétel a kimutatásban, ha így állítod."
              defaultOpen
            >
              <BusinessTaxSettingsEditor value={businessSettings} onChange={setBusinessSettings} />
            </SettingsCollapsibleSection>

            <SettingsCollapsibleSection
              title="Csatornák, fizetés, státuszok"
              description="Rendelés mezők listái és státusz színek — webshop nélkül is."
            >
              <BusinessOptionsEditor value={businessSettings} onChange={setBusinessSettings} />
            </SettingsCollapsibleSection>
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Zsebpénz"
            description="Gyerekek zsebpénze és költései — családi modul."
            enabled={pocketMoneyEnabled}
            tierBadge={pocketMoneyProps.tierBadge}
            comingSoon={pocketMoneyProps.comingSoon}
            platformPreview={pocketMoneyProps.platformPreview}
            onToggle={pocketMoneyProps.onToggle}
            icon={<Coins size={22} strokeWidth={2} />}
            iconClassName="bg-[#FDF0DC] text-[#9A5F04] border border-[#F2DCAE]"
            footer={
              <Button
                type="button"
                onClick={() => void handlePocketMoneySave()}
                loading={isPocketMoneySaving}
                disabled={isPocketMoneySaving}
              >
                <Save size={13} />
                {isPocketMoneySaving ? 'Mentés…' : 'Zsebpénz mentése'}
              </Button>
            }
          >
            {pocketMoneyProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része.
              </InsightBanner>
            ) : (
              <>
                <SettingsCollapsibleSection title="Pénznemek" description="Alap és támogatott devizák.">
                  <PocketMoneySettingsEditor value={pocketMoneySettings} onChange={setPocketMoneySettings} />
                </SettingsCollapsibleSection>
                <SettingsCollapsibleSection
                  title="Kamatozás"
                  description="Havi kamat %, alapösszeg (egyenleg vagy havi kiosztás) és mikor jár."
                >
                  <PocketMoneyInterestSettingsEditor
                    value={pocketMoneySettings}
                    onChange={setPocketMoneySettings}
                  />
                </SettingsCollapsibleSection>
              </>
            )}
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Biztosítások"
            description="Szerződések, díjak és megújítási emlékeztetők."
            enabled={insuranceEnabled}
            tierBadge={insuranceProps.tierBadge}
            comingSoon={insuranceProps.comingSoon}
            platformPreview={insuranceProps.platformPreview}
            onToggle={insuranceProps.onToggle}
            icon={<Shield size={22} strokeWidth={2} />}
            iconClassName="bg-[#E8F1FC] text-[#1F5FA8] border border-[#D9E2EF]"
            footer={
              <Button
                type="button"
                onClick={() => void handleInsuranceSave()}
                loading={isInsuranceSaving}
                disabled={isInsuranceSaving}
              >
                <Save size={13} />
                {isInsuranceSaving ? 'Mentés…' : 'Biztosítások mentése'}
              </Button>
            }
          >
            {insuranceProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része.
              </InsightBanner>
            ) : (
              <>
                <SettingsCollapsibleSection title="Emlékeztetők és pénznemek">
                  <InsuranceSettingsEditor value={insuranceSettings} onChange={setInsuranceSettings} />
                </SettingsCollapsibleSection>
              </>
            )}
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Bérbeadás"
            description="Bérleti ingatlanok és havi bevételek nyilvántartása."
            enabled={rentalEnabled}
            tierBadge={rentalProps.tierBadge}
            comingSoon={rentalProps.comingSoon}
            platformPreview={rentalProps.platformPreview}
            onToggle={rentalProps.onToggle}
            icon={<Home size={22} strokeWidth={2} />}
            iconClassName="bg-[#E3EEF9] text-[#125E9F] border border-[#D9E2EF]"
            footer={
              <Button
                type="button"
                onClick={() => void handleModuleSave('rental_enabled', rentalEnabled, setIsRentalSaving, 'Bérbeadás')}
                loading={isRentalSaving}
                disabled={isRentalSaving}
              >
                <Save size={13} />
                {isRentalSaving ? 'Mentés…' : 'Bérbeadás mentése'}
              </Button>
            }
          >
            {rentalProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része.
              </InsightBanner>
            ) : (
              <SettingsCollapsibleSection title="Emlékeztetők és pénznemek">
                <RentalSettingsEditor value={rentalSettings} onChange={setRentalSettings} />
              </SettingsCollapsibleSection>
            )}
          </ModuleFeatureCard>

          <ModuleFeatureCard
            title="Kintlévőség"
            description="Magán kölcsönök és előlegek — kinek adtál, miből, mennyi van még nála."
            enabled={receivablesEnabled}
            tierBadge={receivablesProps.tierBadge}
            comingSoon={receivablesProps.comingSoon}
            platformPreview={receivablesProps.platformPreview}
            onToggle={receivablesProps.onToggle}
            icon={<HandCoins size={22} strokeWidth={2} />}
            iconClassName="bg-teal-500/12 text-teal-600 border border-teal-500/20"
            footer={
              <Button
                type="button"
                onClick={() =>
                  void handleModuleSave(
                    'receivables_enabled',
                    receivablesEnabled,
                    setIsReceivablesSaving,
                    'Kintlévőség',
                  )
                }
                loading={isReceivablesSaving}
                disabled={isReceivablesSaving}
              >
                <Save size={13} />
                {isReceivablesSaving ? 'Mentés…' : 'Kintlévőség mentése'}
              </Button>
            }
          >
            {receivablesProps.tierLocked ? (
              <InsightBanner tone="warning" icon={ShieldAlert} title="Nincs a csomagodban">
                Ez a modul a Pro csomag része.
              </InsightBanner>
            ) : (
              <p className="text-sm text-[#5A6B84]">
                A Pénzügyek menüben jelenik meg. Nem keveredik a Tartozások modullal (amit te tartozol).
              </p>
            )}
          </ModuleFeatureCard>

        </div>
      )}

      {isAdmin && (
        <div className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-4 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-[#13233B]">Vezérlőpult</h3>
            <p className="text-sm text-[#5A6B84] mt-1">Widget sorrend és megjelenés — egész háztartásra érvényes.</p>
          </div>
          <DashboardSettingsEditor value={dashboardSettings} onChange={setDashboardSettings} />
          <div className="flex justify-end pt-2">
            <Button type="button" onClick={() => void handleDashboardSave()} loading={isDashboardSaving} disabled={isDashboardSaving}>
              <Save size={13} />
              {isDashboardSaving ? 'Mentés…' : 'Vezérlőpult mentése'}
            </Button>
          </div>
        </div>
      )}

      <ConfirmDeleteModal />
    </>
  );
}
