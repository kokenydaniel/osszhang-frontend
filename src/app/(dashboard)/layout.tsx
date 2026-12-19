'use client';

import { useState, useEffect, useLayoutEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { isStoreLoading } from '@/utils/loadable-status';
import { Lock } from 'lucide-react';
import Link from 'next/link';
import { ChangePasswordModal } from '@/components/auth/ChangePasswordModal';
import { UpgradeModal } from '@/components/subscription/UpgradeModal';
import { HouseholdOnboardingWizard } from '@/components/onboarding/HouseholdOnboardingWizard';
import { canAccessModule, type ModuleId } from '@/helpers/module-access';
import { shouldUseMaintenanceOnlySession } from '@/config/platform-feature-flags';
import { resolveRouteTierUpgradeRequirement } from '@/helpers/route-tier-guard';
import { openUpgradeModal } from '@/stores/useUpgradeModalStore';
import { needsHouseholdOnboarding } from '@/helpers/household-onboarding';
import { loadRouteData } from '@/helpers/route-data';
import { formatDisplayName } from '@/utils/person-name';
import {
  isPartialHouseholdUser,
  isPathAllowedForPartial,
  PARTIAL_HOME_PATH,
  postLoginPath,
} from '@/utils/household-role';
import { ImpersonationBanner } from '@/components/admin/ImpersonationBanner';
import { IMPERSONATION_SESSION_CHANGED } from '@/helpers/impersonation-session';
import { SystemAnnouncementBanner } from '@/components/layout/SystemAnnouncementBanner';
import { ProductUpdateModal } from '@/components/layout/ProductUpdateModal';
import { HelpAssistantWidget } from '@/components/help/help-assistant-widget';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';
import { AppLockScreen } from '@/components/auth/app-lock-gate';
import { useAppLockStore } from '@/stores/useAppLockStore';
import { appLockMode, isAppLockExemptPath, passkeyOnDevice, setPasskeyOnDevice } from '@/helpers/app-lock';
import { listPasskeys } from '@/helpers/passkeys';
import classNames from 'classnames';

function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={`rounded-lg bg-card border border-border animate-pulse ${className ?? ''}`}>
      <div className="p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-md bg-muted" />
          <div className="h-3 w-24 bg-muted rounded" />
        </div>
        <div className="h-7 w-32 bg-muted rounded" />
        <div className="h-3 w-20 bg-muted rounded" />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Betöltés"
      className="flex min-h-dvh w-full flex-col gap-5 bg-background p-4 md:p-8"
    >
      <span className="sr-only">Betöltés…</span>
      <div aria-hidden className="flex h-14 items-center justify-between border-b border-border">
        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
        <div className="h-8 w-36 animate-pulse rounded-md bg-muted" />
      </div>
      <div aria-hidden className="rounded-lg bg-card border border-border animate-pulse p-4 sm:p-6">
        <div className="flex items-center gap-4">
          <div className="h-10 w-10 rounded-lg bg-muted" />
          <div className="flex flex-col gap-2">
            <div className="h-6 w-40 bg-muted rounded" />
            <div className="h-3 w-28 bg-muted rounded" />
          </div>
        </div>
      </div>
      <div aria-hidden className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
      </div>
      <div aria-hidden className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <SkeletonCard key={i} />)}
      </div>
      <div aria-hidden className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <div className="lg:col-span-3 rounded-lg bg-card border border-border animate-pulse h-72" />
        <div className="lg:col-span-2 rounded-lg bg-card border border-border animate-pulse h-72" />
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [impersonationEpoch, setImpersonationEpoch] = useState(0);

  const { user, status, refreshSessionQuiet } = useAuthStore();
  const appLocked = useAppLockStore((s) => s.locked);
  const lockAppIfNeeded = useAppLockStore((s) => s.lockIfNeeded);
  const appLockActive = appLocked && Boolean(user) && !isAppLockExemptPath(pathname);
  const { selectedMonth, selectedYear, setSelectedMonth, setSelectedYear } = usePeriodStore();
  const isMaintenanceRoute = pathname.startsWith('/maintenance');
  const maintenanceOnly = shouldUseMaintenanceOnlySession(user);

  const partialUser = isPartialHouseholdUser(user);
  const partialBlocked = partialUser && !isPathAllowedForPartial(pathname);

  useLayoutEffect(() => {
    if (isStoreLoading(status) || !user) return;
    if (maintenanceOnly && !isMaintenanceRoute) {
      router.replace('/maintenance');
      return;
    }
    // Partial participant (only utilities + own share): every other route,
    // including the dashboard, lands on the utilities page.
    if (partialBlocked) {
      router.replace(PARTIAL_HOME_PATH);
    }
  }, [isMaintenanceRoute, maintenanceOnly, partialBlocked, router, status, user]);

  useEffect(() => {
    if (isMaintenanceRoute || maintenanceOnly || partialBlocked) return;
    if (isStoreLoading(status)) return;
    if (!user || appLockActive) return;
    void loadRouteData(pathname, user);
  }, [appLockActive, isMaintenanceRoute, maintenanceOnly, partialBlocked, pathname, status, user?.id]);

  useEffect(() => {
    if (isMaintenanceRoute || maintenanceOnly) return;
    if (isStoreLoading(status) || appLockActive) return;
    void refreshSessionQuiet();
  }, [appLockActive, isMaintenanceRoute, maintenanceOnly, pathname, refreshSessionQuiet, status]);

  useEffect(() => {
    if (isMaintenanceRoute || maintenanceOnly) return;
    if (isStoreLoading(status) || !user) return;
    const tierBlocked = resolveRouteTierUpgradeRequirement(user, pathname);

    if (tierBlocked) {
      openUpgradeModal({
        requiredTier: tierBlocked.requiredTier,
        featureLabel: tierBlocked.featureLabel,
        moduleId: tierBlocked.moduleId,
        featureId: tierBlocked.featureId,
      });
      router.replace(postLoginPath(user));
    }
  }, [pathname, router, status, user]);

  useEffect(() => {
    const syncImpersonation = () => setImpersonationEpoch((value) => value + 1);
    window.addEventListener(IMPERSONATION_SESSION_CHANGED, syncImpersonation);
    return () => window.removeEventListener(IMPERSONATION_SESSION_CHANGED, syncImpersonation);
  }, []);

  // Passkey registered before this feature existed: discover it once
  // after sign-in, remember it on this device and lock right away.
  // In PIN mode this also enables the Face ID corner on the keypad.
  useEffect(() => {
    if (!user || appLocked || passkeyOnDevice() || appLockMode() === 'off') return;
    if (isAppLockExemptPath(pathname)) return;
    let cancelled = false;
    void listPasskeys()
      .then((list) => {
        if (cancelled || list.length === 0) return;
        setPasskeyOnDevice(true);
        lockAppIfNeeded(window.location.pathname, true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // App lock: hide finances whenever the app leaves the foreground
  // (home screen, app switcher, screen off). Unlock happens on the
  // lock screen with PIN / Face ID / password; exempt flows (bank consent
  // callback) and in-flight ceremonies are handled in helpers/app-lock.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        lockAppIfNeeded(window.location.pathname, Boolean(useAuthStore.getState().user));
      }
    };
    const onPageHide = () => {
      lockAppIfNeeded(window.location.pathname, Boolean(useAuthStore.getState().user));
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [lockAppIfNeeded]);

  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed');
    if (saved !== null) setCollapsed(JSON.parse(saved));
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : 'unset';
    return () => { document.body.style.overflow = 'unset'; };
  }, [mobileOpen]);

  const handleToggle = () => {
    setCollapsed((prev) => {
      localStorage.setItem('sidebar-collapsed', JSON.stringify(!prev));
      return !prev;
    });
  };

  const currentUser = {
    name: user ? formatDisplayName(user.first_name, user.last_name) || 'Betöltés...' : 'Betöltés...',
  };

  const hasPermissionForRoute = () => {
    if (!user) return true;
    const routes: [string, ModuleId][] = [
      ['/budget', 'budget'],
      ['/savings', 'savings'],
      ['/debts', 'debts'],
      ['/rezsi-es-kozmuvek', 'utilities'],
      ['/business', 'business'],
      ['/pocket-money', 'pocket_money'],
      ['/insurance', 'insurance'],
      ['/rental', 'rental'],
      ['/receivables', 'receivables'],
    ];
    if (pathname.startsWith('/rezsi-es-kozmuvek')) {
      return canAccessModule(user, 'utilities') || canAccessModule(user, 'meters');
    }
    for (const [prefix, moduleId] of routes) {
      if (pathname.startsWith(prefix)) {
        return canAccessModule(user, moduleId);
      }
    }
    return true;
  };

  const blockedModule = (() => {
    if (!user) return null;
    const routes: [string, ModuleId][] = [
      ['/budget', 'budget'],
      ['/savings', 'savings'],
      ['/debts', 'debts'],
      ['/rezsi-es-kozmuvek', 'utilities'],
      ['/business', 'business'],
      ['/pocket-money', 'pocket_money'],
      ['/insurance', 'insurance'],
      ['/rental', 'rental'],
      ['/receivables', 'receivables'],
    ];
    if (
      pathname.startsWith('/rezsi-es-kozmuvek') &&
      !canAccessModule(user, 'utilities') &&
      !canAccessModule(user, 'meters')
    ) {
      return 'utilities';
    }
    for (const [prefix, moduleId] of routes) {
      if (pathname.startsWith(prefix) && !canAccessModule(user, moduleId)) {
        return moduleId;
      }
    }
    return null;
  })();

  const isAllowed = hasPermissionForRoute();
  const showOnboarding = !maintenanceOnly && needsHouseholdOnboarding(user);

  useEffect(() => {
    if (isMaintenanceRoute) return;
    if (!isStoreLoading(status) && !user) {
      router.replace('/login');
    }
  }, [isMaintenanceRoute, router, status, user]);

  if (isStoreLoading(status)) {
    return <DashboardSkeleton />;
  }

  if (isMaintenanceRoute || maintenanceOnly) {
    if (maintenanceOnly && !isMaintenanceRoute) {
      return <DashboardSkeleton />;
    }
    return <>{children}</>;
  }

  if (!user) {
    return <DashboardSkeleton />;
  }

  if (appLockActive) {
    return <AppLockScreen />;
  }

  if (partialBlocked) {
    return <DashboardSkeleton />;
  }

  return (
    <div className={classNames('flex min-h-screen flex-col bg-background', showOnboarding && 'overflow-hidden')}>
      <ChangePasswordModal />
      <UpgradeModal />
      <ProductUpdateModal />
      <ImpersonationBanner />
      <SystemAnnouncementBanner />
      <div className={classNames('flex min-h-0 flex-1', showOnboarding && 'pointer-events-none select-none blur-[6px] opacity-60')}>
      <Sidebar
        collapsed={collapsed}
        onToggle={handleToggle}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className="flex flex-1 flex-col min-w-0">
        <Header
          pathname={pathname}
          month={selectedMonth}
          year={selectedYear}
          onMonthChange={setSelectedMonth}
          onYearChange={setSelectedYear}
          user={currentUser}
          onMobileMenuToggle={() => setMobileOpen((p) => !p)}
        />
        <main key={impersonationEpoch} className="w-full flex-1 overflow-x-hidden px-3.5 pt-2.5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:pt-3.5 lg:px-[26px] lg:pt-[22px] lg:pb-[22px]">
          {!isAllowed ? (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center p-8 max-w-sm mx-auto mt-12">
              <div className="h-11 w-11 rounded-md bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive mb-5">
                <Lock size={18} />
              </div>
              <h2 className="text-base font-semibold text-foreground mb-2">Hozzáférés megtagadva</h2>
              <p className="text-sm text-muted-foreground mb-6">
                {blockedModule &&
                      user?.role !== 'admin' &&
                      typeof blockedModule === 'string' &&
                      !user?.permissions?.includes(blockedModule)
                    ? 'Ehhez a modulhoz nincs jogosultságod. Kérd meg az adminisztrátort!'
                    : 'Ez a modul nincs bekapcsolva a háztartásban, vagy nincs hozzáférésed hozzá.'}
              </p>
              <Link
                href={postLoginPath(user)}
                className="inline-flex min-h-11 items-center px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium hover:bg-primary/90 transition-colors"
              >
                {partialUser ? 'Vissza a Rezsi oldalra' : 'Vissza az Irányítópultra'}
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      </div>
      {!showOnboarding && (
        <MobileBottomNav drawerOpen={mobileOpen} onMoreClick={() => setMobileOpen((p) => !p)} />
      )}
      {showOnboarding && <HouseholdOnboardingWizard />}
      {!showOnboarding && !partialUser && <HelpAssistantWidget />}
    </div>
  );
}
