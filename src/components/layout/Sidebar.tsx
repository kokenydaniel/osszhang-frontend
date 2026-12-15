'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/useAuthStore';
import config from '@/config/config';
import { canAccessModule, isHouseholdModuleId, type ModuleId } from '@/helpers/module-access';
import {
  canAccessModuleByTier,
  requiresUpgradeForModule,
  showTierBadgeForModule,
} from '@/helpers/check-access';
import { useUpgradeModalStore } from '@/stores/useUpgradeModalStore';
import { isPlatformAdmin } from '@/config/platform-admin';
import classNames from 'classnames';
import {
  LayoutDashboard, Wallet, Home, Settings,
  TrendingUp, Gauge,   PanelLeftClose, PanelLeftOpen, X, Command,
  PiggyBank, TrendingDown, Wrench, Megaphone, MapPinned,
  Coins, Shield, Building2, HandCoins, Plug, Bot, ScrollText, Webhook, MessageSquareWarning, Sparkles, Layers, Package,
  CircleHelp, MessageCircleQuestion,
} from 'lucide-react';
import { TierBadge } from '@/components/subscription/TierBadge';
import { useAdminFeedbackAttentionCount } from '@/hooks/useAdminFeedbackAttentionCount';
import { useUserFeedbackUnreadCount } from '@/hooks/useUserFeedbackUnreadCount';
import { isPartialHouseholdUser } from '@/utils/household-role';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onMobileClose }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const openUpgrade = useUpgradeModalStore((s) => s.open);
  const platformAdmin = isPlatformAdmin(user);
  const { count: feedbackAttentionCount } = useAdminFeedbackAttentionCount(platformAdmin);
  const { count: feedbackUnreadCount } = useUserFeedbackUnreadCount(!platformAdmin && !!user);

  const appName = config.branding.appName;
  const businessName = user?.household?.business_name ?? user?.household?.business_name ?? 'Vállalkozás';

  const navGroups = [
    {
      section: null,
      items: [{ href: '/', icon: LayoutDashboard, label: 'Irányítópult', id: 'dashboard' as const }],
    },
    {
      section: 'Pénzügyek',
      items: [
        { href: '/budget', icon: Wallet, label: 'Költségvetés', id: 'budget' as const },
        { href: '/savings', icon: PiggyBank, label: 'Megtakarítások', id: 'savings' as const },
        { href: '/debts', icon: TrendingDown, label: 'Tartozások', id: 'debts' as const },
        { href: '/receivables', icon: HandCoins, label: 'Kintlévőség', id: 'receivables' as const },
        { href: '/pocket-money', icon: Coins, label: 'Zsebpénz', id: 'pocket_money' as const },
        { href: '/insurance', icon: Shield, label: 'Biztosítások', id: 'insurance' as const },
        { href: '/rental', icon: Building2, label: 'Bérbeadás', id: 'rental' as const },
      ],
    },
    {
      section: 'Háztartás',
      items: [
        { href: '/utilities', icon: Home, label: 'Rezsi', id: 'utilities' as const },
        { href: '/meters', icon: Gauge, label: 'Közműórák', id: 'meters' as const },
      ],
    },
    {
      section: 'Vállalkozás',
      items: [{ href: '/business', icon: TrendingUp, label: businessName, id: 'business' as const }],
    },
    {
      section: 'Okos eszközök',
      items: [
        {
          href: '/tools/travel',
          icon: MapPinned,
          label: config.modules.labels.travel_planner,
          id: 'travel_planner' as const,
        },
      ],
    },
    {
      section: 'Rendszer',
      items: [
        { href: '/help', icon: CircleHelp, label: 'Súgó', id: 'help' as const },
        { href: '/settings', icon: Settings, label: 'Beállítások', id: 'settings' as const },
      ],
    },
    ...(isPlatformAdmin(user)
      ? [
          {
            section: 'Platform admin',
            items: [
              { href: '/admin/households', icon: Home, label: 'Háztartások', id: 'admin-households' as const },
              {
                href: '/admin/feedback-reports',
                icon: MessageSquareWarning,
                label: 'Bejelentések',
                id: 'admin-feedback-reports' as const,
              },
            ],
          },
          {
            section: 'Kiadás & funkciók',
            items: [
              { href: '/admin/modules', icon: Layers, label: 'Modul kiadás', id: 'admin-modules' as const },
              {
                href: '/admin/platform-services',
                icon: Package,
                label: 'Platform szolgáltatások',
                id: 'admin-platform-services' as const,
              },
              { href: '/admin/integrations', icon: Plug, label: 'Integrációk', id: 'admin-integrations' as const },
              { href: '/admin/ai-features', icon: Bot, label: 'AI kapcsolók', id: 'admin-ai-features' as const },
            ],
          },
          {
            section: 'Üzemeltetés',
            items: [
              { href: '/admin/features', icon: Wrench, label: 'Karbantartás & béta', id: 'admin-features' as const },
              { href: '/admin/announcements', icon: Megaphone, label: 'Rendszerüzenetek', id: 'admin-announcements' as const },
              { href: '/admin/webhooks', icon: Webhook, label: 'Webhook-ok', id: 'admin-webhooks' as const },
              { href: '/admin/audit-logs', icon: ScrollText, label: 'Audit napló', id: 'admin-audit-logs' as const },
              { href: '/admin/product-updates', icon: Sparkles, label: 'Újdonságok', id: 'admin-product-updates' as const },
            ],
          },
        ]
      : []),
  ];

  const globalNavIds = [
    'dashboard',
    'help',
    'settings',
    'feedback',
    ...([
      'admin-households',
      'admin-features',
      'admin-modules',
      'admin-platform-services',
      'admin-announcements',
      'admin-product-updates',
      'admin-feedback-reports',
      'admin-integrations',
      'admin-ai-features',
      'admin-webhooks',
      'admin-audit-logs',
    ] as const),
  ];

  // Segment-boundary match: a plain prefix match can light up two
  // items at once (e.g. a parent route and a sibling sharing a prefix).
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const partialUser = isPartialHouseholdUser(user);

  const isNavVisible = (id: string) => {
    if (!user) return false;
    // Partial participant: only utilities, help and settings exist.
    if (partialUser) {
      return id === 'utilities' || id === 'help' || id === 'settings';
    }
    if (globalNavIds.includes(id as (typeof globalNavIds)[number])) {
      return true;
    }
    if (isHouseholdModuleId(id)) {
      return canAccessModule(user, id);
    }
    return false;
  };

  const handleNavClick = (
    e: React.MouseEvent,
    href: string,
    moduleId: string,
    label: string,
  ) => {
    if (
      !user || globalNavIds.includes(moduleId as (typeof globalNavIds)[number])
    ) {
      onMobileClose?.();
      return;
    }

    if (isHouseholdModuleId(moduleId) && !canAccessModule(user, moduleId)) {
      e.preventDefault();
      return;
    }

    if (isHouseholdModuleId(moduleId)) {
      const upgradeTier = requiresUpgradeForModule(user, moduleId);
      if (upgradeTier) {
        e.preventDefault();
        openUpgrade({
          requiredTier: upgradeTier === 'premium' ? 'premium' : 'pro',
          featureLabel: label,
          moduleId,
        });
        return;
      }
    }

    onMobileClose?.();
  };

  const showLabels = !collapsed || mobileOpen;

  return (
    <>
      {mobileOpen && (
        <div
          aria-hidden
          className="fixed inset-0 z-40 bg-[#211D33]/40 lg:hidden animate-in fade-in duration-150"
          onClick={onMobileClose}
        />
      )}

      <aside
        className={classNames(
          'fixed lg:sticky top-0 left-0 z-50 flex h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] lg:pt-0 lg:pb-0',
          'border-r border-border bg-sidebar transition-[width,transform] duration-200 ease-out',
          collapsed ? 'lg:w-[68px]' : 'w-[224px]',
          mobileOpen
            ? 'w-[min(280px,85vw)] translate-x-0 shadow-xl lg:w-[224px] lg:shadow-none'
            : 'w-[224px] -translate-x-full lg:translate-x-0',
        )}
      >
        <div
          className={classNames(
            'flex h-14 shrink-0 items-center border-b border-border px-4',
            !showLabels && 'justify-center px-0',
          )}
        >
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-primary">
            <Command size={18} className="text-primary-foreground" strokeWidth={2.5} />
          </div>
          {showLabels && (
            <span className="ml-2.5 min-w-0 truncate text-[19px] font-extrabold leading-none text-[#211D33]">
              {appName}
            </span>
          )}
          {mobileOpen && (
            <button
              type="button"
              onClick={onMobileClose}
              aria-label="Menü bezárása"
              className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-foreground/75 hover:bg-sidebar-accent hover:text-foreground lg:hidden"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav aria-label="Fő navigáció" className="flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto px-3 py-4">
          {navGroups.map((group, gi) => {
            const items = group.items.filter((i) => isNavVisible(i.id));
            if (!items.length) return null;
            return (
              <div key={gi} className="flex flex-col gap-0.5">
                {group.section && showLabels && (
                  <p className="px-3 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.06em] leading-none text-[#6E6A82]">
                    {group.section}
                  </p>
                )}
                {items.map((item) => {
                  const active = isActive(item.href);
                  const Icon = item.icon;
                  const isGlobalNav = globalNavIds.includes(item.id as (typeof globalNavIds)[number]);
                  const moduleId = item.id as ModuleId;
                  const tierLocked =
                    user &&
                    !isGlobalNav &&
                    isHouseholdModuleId(moduleId) &&
                    canAccessModule(user, moduleId) &&
                    !canAccessModuleByTier(user, moduleId);
                  const badgeTier =
                    !isGlobalNav && isHouseholdModuleId(moduleId)
                      ? showTierBadgeForModule(user, moduleId)
                      : null;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={(e) => handleNavClick(e, item.href, item.id, item.label)}
                      aria-current={active ? 'page' : undefined}
                      title={!showLabels ? item.label : undefined}
                      className={classNames(
                        'nav-item',
                        active && 'active',
                        !showLabels && 'justify-center px-2',
                        tierLocked && 'opacity-90',
                      )}
                    >
                      <Icon size={18} strokeWidth={2} className="nav-icon shrink-0" />
                      {showLabels && (
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      )}
                      {showLabels && item.id === 'admin-feedback-reports' && feedbackAttentionCount > 0 ? (
                        <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#9A5F04] px-[7px] text-[11px] font-bold leading-none text-white">
                          {feedbackAttentionCount > 99 ? '99+' : feedbackAttentionCount}
                        </span>
                      ) : null}
                      {showLabels && badgeTier && (
                        <TierBadge tier={badgeTier === 'premium' ? 'premium' : 'pro'} className="shrink-0" />
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {!partialUser && (
        <div className="mt-auto shrink-0 border-t border-border/80 px-3 pb-0.5 pt-3">
          <button
            type="button"
            onClick={() => {
              onMobileClose?.();
              window.dispatchEvent(new Event('osszhang:open-help'));
            }}
            title={!showLabels ? 'Súgó asszisztens' : undefined}
            className={classNames('nav-item w-full text-left', !showLabels && 'justify-center px-2')}
          >
            <MessageCircleQuestion size={18} strokeWidth={2} className="nav-icon shrink-0" />
            {showLabels && <span className="min-w-0 flex-1 truncate">Súgó asszisztens</span>}
          </button>
        </div>
        )}

        {!platformAdmin && !partialUser ? (
          <div className="shrink-0 px-3 pb-3 pt-0.5">
            <Link
              href="/feedback"
              aria-current={isActive('/feedback') ? 'page' : undefined}
              onClick={() => onMobileClose?.()}
              title={!showLabels ? 'Visszajelzés' : undefined}
              className={classNames(
                'nav-item',
                isActive('/feedback') && 'active',
                !showLabels && 'justify-center px-2',
              )}
            >
              <MessageSquareWarning size={18} strokeWidth={2} className="nav-icon shrink-0" />
              {showLabels && <span className="min-w-0 flex-1 truncate">Visszajelzés</span>}
              {showLabels && feedbackUnreadCount > 0 ? (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-[7px] text-[11px] font-bold leading-none text-primary-foreground">
                  {feedbackUnreadCount > 9 ? '9+' : feedbackUnreadCount}
                </span>
              ) : null}
            </Link>
          </div>
        ) : null}

        <div className="hidden shrink-0 border-t border-border p-2 lg:block">
          <button
            onClick={onToggle}
            className={classNames(
              'hidden lg:flex min-h-11 w-full items-center justify-center gap-2 rounded-[8px] px-3',
              'text-[13px] font-bold leading-none text-[#6E6A82] transition-colors hover:bg-sidebar-accent hover:text-foreground',
            )}
          >
            {collapsed ? (
              <PanelLeftOpen size={16} />
            ) : (
              <>
                <PanelLeftClose size={16} />
                <span>Összecsukás</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
