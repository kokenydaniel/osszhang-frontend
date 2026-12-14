'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Settings, LogOut, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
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

export function Header({ pathname, month, year, onMonthChange, onYearChange, user }: HeaderProps) {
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
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1.5 bg-[#F7F8FA] px-2 sm:gap-3 sm:px-4 lg:px-[26px]">
      <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight text-foreground lg:hidden">
        {getPageTitle(pathname)}
      </p>

      <div className="hidden flex-1 lg:block" aria-hidden />


      {showMonthPicker && (
      <div className="relative flex shrink-0 items-center self-center gap-0.5 rounded-full border border-[#E6E3F2] bg-white px-1 py-1 font-bold sm:gap-2 sm:px-2.5 sm:py-1.5">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={prevMonth}
          className="h-[42px] w-11 lg:h-[34px] lg:w-9 text-foreground/75"
          id="prev-month-btn"
          aria-label="Előző hónap"
        >
          <ChevronLeft size={16} strokeWidth={2.5} />
        </Button>
        <button
          type="button"
          className="flex min-h-11 min-w-[64px] items-center justify-center px-0.5 text-center text-xs font-medium tabular-nums text-foreground sm:min-w-[92px] sm:px-1"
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
          className="h-[42px] w-11 lg:h-[34px] lg:w-9 text-foreground/75"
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
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(16rem,calc(100vw-1rem))] rounded-[10px] border border-[#E6E3F2] bg-white p-3 shadow-lg">
              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-11 w-11 lg:h-10 lg:w-10"
                  aria-label="Előző év"
                  onClick={() => setPickerYear((y) => y - 1)}
                >
                  <ChevronLeft size={16} strokeWidth={2.5} />
                </Button>
                <p className="text-sm font-semibold tabular-nums text-foreground">{pickerYear}</p>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="h-11 w-11 lg:h-10 lg:w-10"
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
                      className={`h-11 rounded-lg text-xs font-medium transition-colors lg:h-10 ${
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
                className="mt-2 h-11 w-full rounded-lg text-xs font-medium text-primary hover:bg-muted lg:h-10"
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
            className="flex h-11 lg:h-9 min-w-0 max-w-full items-center gap-2 pl-1.5 pr-2 text-sm sm:pr-2.5"
            aria-label="Felhasználói menü"
          >
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[0.6rem] font-semibold text-primary-foreground">
              {initials}
            </div>
            <span className="hidden max-w-[160px] truncate whitespace-nowrap font-medium text-foreground md:block">
              {user?.name ?? 'Tag'}
            </span>
            <ChevronDown
              size={12}
              strokeWidth={2.5}
              className="hidden shrink-0 md:block text-muted-foreground transition-transform data-[state=open]:rotate-180"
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
