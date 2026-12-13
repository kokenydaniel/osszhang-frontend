'use client';

import { useRouter } from 'next/navigation';
import { Settings, LogOut, ChevronDown, Menu, ChevronLeft, ChevronRight, MessageCircleQuestion } from 'lucide-react';
import { formatMonthYear } from '@/utils';
import config from '@/config/config';
import { useLogout } from '@/hooks/useLogout';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';

interface HeaderProps {
  pathname: string;
  month: number;
  year: number;
  onMonthChange: (month: number) => void;
  onYearChange: (year: number) => void;
  user: { name: string } | null;
  onMobileMenuToggle?: () => void;
}

// Same module names as the Sidebar / bottom navigation.
const pageTitles: Record<string, string> = {
  '/': 'Irányítópult',
  '/budget': 'Költségvetés',
  '/savings': 'Megtakarítások',
  '/debts': 'Tartozások',
  '/receivables': 'Kintlévőség',
  '/pocket-money': 'Zsebpénz',
  '/insurance': 'Biztosítások',
  '/rental': 'Bérbeadás',
  '/business': 'Vállalkozás',
  '/utilities': 'Rezsi',
  '/meters': 'Közműórák',
  '/tools/travel': 'Utazástervező',
  '/help': 'Súgó',
  '/feedback': 'Visszajelzés',
  '/settings': 'Beállítások',
  '/admin': 'Platform admin',
};

function getPageTitle(pathname: string) {
  if (pathname === '/') return pageTitles['/'];
  const match = Object.entries(pageTitles).find(([k]) => k !== '/' && pathname.startsWith(k));
  return match?.[1] ?? config.branding.appName;
}

export function Header({ pathname, month, year, onMonthChange, onYearChange, user, onMobileMenuToggle }: HeaderProps) {
  const router = useRouter();
  const { logout } = useLogout();

  const prevMonth = () => {
    if (month === 1) { onMonthChange(12); onYearChange(year - 1); }
    else onMonthChange(month - 1);
  };
  const nextMonth = () => {
    if (month === 12) { onMonthChange(1); onYearChange(year + 1); }
    else onMonthChange(month + 1);
  };

  const showMonthPicker = !pathname.startsWith('/settings') && !pathname.startsWith('/help');
  const initials = user?.name
    ? user.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
    : 'ÖS';

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1.5 border-b border-border bg-background px-2 shadow-[0_1px_0_oklch(0.20_0.02_265/0.02)] sm:gap-3 sm:px-4 md:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="hidden h-11 w-11 shrink-0 text-foreground/75 sm:flex landscape:lg:hidden"
        onClick={onMobileMenuToggle}
        id="mobile-menu-btn"
        aria-label="Menü megnyitása"
      >
        <Menu size={20} />
      </Button>

      <p className="hidden min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-foreground sm:block landscape:lg:flex-none">
        {getPageTitle(pathname)}
      </p>

      <div className="hidden flex-1 landscape:lg:block" />

      {/* Help lives in the header on mobile instead of a floating button
          covering content/controls; the widget listens for this event. */}
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0 text-foreground/75 landscape:lg:hidden"
        onClick={() => window.dispatchEvent(new Event('osszhang:open-help'))}
        aria-label="Súgó asszisztens megnyitása"
      >
        <MessageCircleQuestion size={20} />
      </Button>

      {showMonthPicker && (
      <div className="flex h-11 max-h-11 shrink-0 items-center self-center overflow-hidden rounded-md border border-border bg-card">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={prevMonth}
          className="h-[42px] w-11 text-foreground/75"
          id="prev-month-btn"
          aria-label="Előző hónap"
        >
          <ChevronLeft size={16} strokeWidth={2.5} />
        </Button>
        <span className="min-w-[74px] text-center text-xs font-medium tabular-nums text-foreground sm:min-w-[92px]">
          {formatMonthYear(month, year)}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={nextMonth}
          className="h-[42px] w-11 text-foreground/75"
          id="next-month-btn"
          aria-label="Következő hónap"
        >
          <ChevronRight size={16} strokeWidth={2.5} />
        </Button>
      </div>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            id="user-menu-btn"
            className="flex h-11 max-w-none items-center gap-2 pl-1.5 pr-2 text-sm sm:pr-2.5"
            aria-label="Felhasználói menü"
          >
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[0.6rem] font-semibold text-primary-foreground">
              {initials}
            </div>
            <span className="hidden whitespace-nowrap font-medium text-foreground md:block">
              {user?.name ?? 'Tag'}
            </span>
            <ChevronDown
              size={12}
              strokeWidth={2.5}
              className="hidden md:block text-muted-foreground transition-transform data-[state=open]:rotate-180"
            />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuLabel className="font-normal">
            <p className="text-sm font-medium leading-snug break-words text-foreground">{user?.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Háztartás tagja</p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            id="go-settings-btn"
            onClick={() => router.push('/settings')}
            className="gap-2.5 cursor-pointer"
          >
            <Settings size={14} className="text-muted-foreground" />
            Beállítások
          </DropdownMenuItem>
          <DropdownMenuItem
            id="logout-btn"
            onClick={() => void logout()}
            variant="destructive"
            className="gap-2.5 cursor-pointer"
          >
            <LogOut size={14} className="text-destructive" />
            Kilépés
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
