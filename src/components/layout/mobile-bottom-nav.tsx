'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import classNames from 'classnames';
import { Gauge, LayoutDashboard, Menu, Wallet, type LucideIcon } from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { canAccessModule, type ModuleId } from '@/helpers/module-access';
import { requiresUpgradeForModule } from '@/helpers/check-access';
import { useUpgradeModalStore } from '@/stores/useUpgradeModalStore';
import { isPartialHouseholdUser } from '@/utils/household-role';

interface MobileBottomNavProps {
  drawerOpen: boolean;
  onMoreClick: () => void;
}

interface BottomNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** null = always visible (dashboard), otherwise mirrors Sidebar module gating. */
  moduleId: ModuleId | null;
}

const ITEMS: BottomNavItem[] = [
  { href: '/', label: 'Irányítópult', icon: LayoutDashboard, moduleId: null },
  { href: '/budget', label: 'Költségvetés', icon: Wallet, moduleId: 'budget' },
  { href: '/rezsi-es-kozmuvek', label: 'Rezsi és közművek', icon: Gauge, moduleId: 'utilities' },
];

function isItemActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}

/**
 * Mobile bottom navigation. Visible exactly when the sidebar collapses into a
 * drawer (below landscape lg), so desktop layout is untouched. Module items
 * follow the same enablement/permission and tier rules as the Sidebar:
 * inaccessible modules are hidden, tier-locked ones open the upgrade modal.
 */
export function MobileBottomNav({ drawerOpen, onMoreClick }: MobileBottomNavProps) {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const openUpgrade = useUpgradeModalStore((s) => s.open);

  const partialUser = isPartialHouseholdUser(user);
  const visibleItems = ITEMS.filter((item) => {
    // Partial participant: only the utilities tab (plus "Több" for
    // settings/help in the drawer).
    if (partialUser) return item.moduleId === 'utilities';
    if (item.moduleId === 'utilities') {
      return user !== null && (canAccessModule(user, 'utilities') || canAccessModule(user, 'meters'));
    }
    return item.moduleId === null || (user !== null && canAccessModule(user, item.moduleId));
  });
  const onBottomNavRoute = visibleItems.some((item) => isItemActive(pathname, item.href));
  // "Több" carries the active state for every route not shown in the bar.
  const moreActive = drawerOpen || !onBottomNavRoute;

  const handleItemClick = (event: React.MouseEvent, item: BottomNavItem) => {
    if (!user || item.moduleId === null) return;
    const upgradeTier = requiresUpgradeForModule(user, item.moduleId);
    if (upgradeTier) {
      event.preventDefault();
      openUpgrade({
        requiredTier: upgradeTier === 'premium' ? 'premium' : 'pro',
        featureLabel: item.label,
        moduleId: item.moduleId,
      });
    }
  };

  const itemClassName = (active: boolean) =>
    classNames(
      'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5',
      'text-[11px] leading-none transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
      active ? 'font-semibold text-primary' : 'font-medium text-foreground/70 active:text-foreground',
    );

  const iconWrapClassName = (active: boolean) =>
    classNames(
      'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
      active && 'bg-primary/12',
    );

  return (
    <nav
      aria-label="Fő navigáció"
      className={classNames(
        'fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-background',
        'pb-[env(safe-area-inset-bottom)]',
        'lg:hidden',
      )}
    >
      {visibleItems.map((item) => {
        const active = isItemActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={(event) => handleItemClick(event, item)}
            aria-current={active ? 'page' : undefined}
            className={itemClassName(active)}
          >
            <span className={iconWrapClassName(active)}>
              <Icon size={20} strokeWidth={active ? 2.4 : 2} aria-hidden />
            </span>
            <span className="max-w-full break-words text-center leading-tight">{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onMoreClick}
        aria-expanded={drawerOpen}
        aria-haspopup="true"
        aria-label="Több menüpont megnyitása"
        className={itemClassName(moreActive)}
      >
        <span className={iconWrapClassName(moreActive)}>
          <Menu size={20} strokeWidth={moreActive ? 2.4 : 2} aria-hidden />
        </span>
        <span className="max-w-full break-words text-center leading-tight">Több</span>
      </button>
    </nav>
  );
}
