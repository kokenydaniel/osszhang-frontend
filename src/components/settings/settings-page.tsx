'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { MetricStrip, PageHeader, type MetricItem } from '@/components/design';
import { SettingsTopTabs } from '@/components/settings/blocks/settings-top-tabs';
import { SettingsProfileTab } from '@/components/settings/profile/profile-tab';
import { SettingsHouseholdTab } from '@/components/settings/household/household-tab';
import { SettingsModulesTab } from '@/components/settings/modules-tab/modules-tab';
import { SettingsDeleteHouseholdModal } from '@/components/settings/household/delete-household-modal';
import { BillingSettings } from '@/components/settings/billing/billing-settings';
import { BankSyncPanel } from '@/components/bank/bank-sync-panel';
import {
  householdRoleLabel,
  isHouseholdReader,
  isPartialHouseholdUser,
} from '@/utils/household-role';
import { useAuthStore } from '@/stores/useAuthStore';
import { CreditCard, Home, Landmark, LayoutGrid, ShieldCheck, User, Users } from 'lucide-react';

export type SettingsTabId = 'profile' | 'household' | 'modules' | 'bank' | 'billing';
const VALID_TABS: SettingsTabId[] = ['profile', 'household', 'modules', 'bank', 'billing'];

export default function SettingsPage() {
  const searchParams = useSearchParams();
  const { user } = useAuthStore();

  const [activeTab, setActiveTab] = useState<SettingsTabId>('profile');
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && VALID_TABS.includes(tab as SettingsTabId)) {
      setActiveTab(tab as SettingsTabId);
    }
  }, [searchParams]);

  const household = user?.household;
  const enabledModuleCount = household
    ? [
        household.budget_enabled,
        household.savings_enabled,
        household.debts_enabled,
        household.utilities_enabled,
        household.meters_enabled,
        household.business_enabled,
        household.pocket_money_enabled,
        household.insurance_enabled,
        household.rental_enabled,
        household.receivables_enabled,
        household.travel_planner_enabled,
        household.utility_split_enabled,
      ].filter(Boolean).length
    : null;
  const partialUser = isPartialHouseholdUser(user);
  const roleLabel = user ? householdRoleLabel(user.role) : '—';
  const summaryMetrics: MetricItem[] = user
    ? [
        {
          label: 'Háztartás',
          value: household?.name ?? '—',
          hint: 'az aktív háztartás neve',
          icon: Home,
          tone: 'primary',
        },
        {
          label: 'Családtagok',
          value: household?.users ? String(household.users.length) : '—',
          hint: 'a háztartáshoz tartozók',
          icon: Users,
          tone: 'info',
        },
        {
          label: 'Szerepköröd',
          value: roleLabel,
          hint: user.email ?? (user.username ? `@${user.username}` : undefined),
          icon: ShieldCheck,
          tone: 'success',
        },
        {
          label: 'Bekapcsolt modulok',
          value: enabledModuleCount !== null ? String(enabledModuleCount) : '—',
          hint: 'a Modulok fülön állítható',
          icon: LayoutGrid,
          tone: 'warning',
        },
      ]
    : [];

  const allSettingsTabs = [
    { id: 'profile' as const, label: 'Profilom', icon: User, hint: 'Személyes adatok, jelszó, fiók törlése' },
    { id: 'household' as const, label: 'Háztartás', icon: Home, hint: 'Név, családtagok, jogosultságok' },
    { id: 'modules' as const, label: 'Modulok', icon: LayoutGrid, hint: 'Bekapcsolható funkciók és beállításaik' },
    { id: 'bank' as const, label: 'Banki szinkron', icon: Landmark, hint: 'Banki egyenleg összekapcsolása' },
    { id: 'billing' as const, label: 'Előfizetés', icon: CreditCard, hint: 'Csomag, fizetés, számlák' },
  ];
  // Partial participant: only their own profile (name, e-mail, password).
  const settingsTabs = partialUser
    ? allSettingsTabs.filter((tab) => tab.id === 'profile')
    : allSettingsTabs;
  const visibleTab: SettingsTabId = partialUser ? 'profile' : activeTab;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1320px] flex-col gap-4 pb-28 max-sm:gap-3 lg:pb-0">
      <PageHeader
        breadcrumbs={[{ label: 'Rendszer' }, { label: 'Beállítások' }]}
        title="Beállítások"
        description="Profil, háztartás és modulok — minden egy helyen."
      />

      {summaryMetrics.length > 0 ? (
        <div className="max-sm:[&_article:nth-child(n+3)]:hidden max-sm:[&_article>div:nth-child(3)]:hidden">
          <MetricStrip items={summaryMetrics} columns={4} variant="separated" gridClassName="grid-cols-2 md:grid-cols-4" />
        </div>
      ) : null}

      <SettingsTopTabs tabs={settingsTabs} active={visibleTab} onChange={setActiveTab} />

      <AnimatePresence mode="wait">
        <motion.div
          key={visibleTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="flex w-full flex-col gap-4"
        >
          {visibleTab === 'profile' && <SettingsProfileTab openDeleteModal={() => setIsDeleteModalOpen(true)} />}
          {visibleTab === 'household' && <SettingsHouseholdTab />}
          {visibleTab === 'modules' && <SettingsModulesTab />}
          {visibleTab === 'bank' && <BankSyncPanel readOnly={isHouseholdReader(user) || partialUser} />}
          {visibleTab === 'billing' && <BillingSettings user={user} />}
        </motion.div>
      </AnimatePresence>

      <SettingsDeleteHouseholdModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
      />
    </div>
  );
}
