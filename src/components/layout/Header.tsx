'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Settings, LogOut, ChevronDown, Menu, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthYear, shortMonthName } from '@/utils';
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(year);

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
        className="hidden h-11 w-11 shrink-0 text-foreground/75 landscape:lg:flex"
        onClick={onMobileMenuToggle}
        id="mobile-menu-btn"
        aria-label="Menü megnyitása"
      >
        <Menu size={20} />
      </Button>

      <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-foreground landscape:lg:flex-none">
        {getPageTitle(pathname)}
      </p>

      <div className="hidden flex-1 landscape:lg:block" />


      {showMonthPicker && (
      <div className="relative flex h-11 max-h-11 shrink-0 items-center self-center rounded-md border border-border bg-card">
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
        <button
          type="button"
          className="min-w-[74px] px-1 text-center text-xs font-medium tabular-nums text-foreground sm:min-w-[92px]"
          aria-label="Hónap választása"
          aria-expanded={pickerOpen}
          onClick={() => {
            setPickerYear(year);
            setPickerOpen((open) => !open);
          }}
        >
          {formatMonthYear(month, year)}
        </button>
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
        {pickerOpen && (
          <>
            <button
              type="button"
              aria-label="Hónapválasztó bezárása"
              className="fixed inset-0 z-40 cursor-default"
              onClick={() => setPickerOpen(false)}
            />
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 rounded-xl border border-border bg-card p-3 shadow-lg">
              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-10 w-10"
                  aria-label="Előző év"
                  onClick={() => setPickerYear((y) => y - 1)}
                >
                  <ChevronLeft size={16} strokeWidth={2.5} />
                </Button>
                <p className="text-sm font-semibold tabular-nums text-foreground">{pickerYear}</p>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-10 w-10"
                  aria-label="Következő év"
                  onClick={() => setPickerYear((y) => y + 1)}
                >
                  <ChevronRight size={16} strokeWidth={2.5} />
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {Array.from({ length: 12 }, (_, index) => index + 1).map((m) => {
                  const selected = m === month && pickerYear === year;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={selected}
                      className={`h-10 rounded-lg text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-primary text-primary-foreground'
                          : 'text-foreground hover:bg-muted'
                      }`}
                      onClick={() => {
                        onYearChange(pickerYear);
                        onMonthChange(m);
                        setPickerOpen(false);
                      }}
                    >
                      {shortMonthName(m)}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="mt-2 h-10 w-full rounded-lg text-xs font-medium text-primary hover:bg-muted"
                onClick={() => {
                  const now = new Date();
                  onYearChange(now.getFullYear());
                  onMonthChange(now.getMonth() + 1);
                  setPickerOpen(false);
                }}
              >
                Ugrás a jelenlegi hónapra
              </button>
            </div>
          </>
        )}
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
