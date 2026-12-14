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
    <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-1.5 bg-[#F7F8FA] px-3 pt-[env(safe-area-inset-top)] sm:gap-3 sm:px-4 lg:px-[26px]">
      {/* One compact row at 360px: short title (never squeezed by the month
          pill), abbreviated month, 32px avatar. The max-width only guards
          against an unexpectedly long fallback title. */}
      <p className="max-w-[42vw] flex-none truncate whitespace-nowrap text-[13px] font-bold leading-snug tracking-tight text-[#211D33] sm:text-sm lg:hidden">
        {getPageTitle(pathname)}
      </p>
      <div className="min-w-0 flex-1 lg:hidden" aria-hidden />

      <div className="hidden flex-1 lg:block" aria-hidden />


      {showMonthPicker && (
      <div className="relative flex shrink-0 items-center self-center gap-0 rounded-full border border-[#E6E3F2] bg-white px-0.5 py-0.5 font-bold sm:gap-0.5 sm:px-1">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={prevMonth}
          className="h-10 w-9 shrink-0 lg:h-[34px] text-foreground/75"
          id="prev-month-btn"
          aria-label="Előző hónap"
        >
          <ChevronLeft size={16} strokeWidth={2.5} />
        </Button>
        <button
          type="button"
          className="flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap px-0.5 text-center text-[13px] font-bold leading-none tabular-nums text-[#211D33] sm:px-1"
          aria-label={`Hónap választása: ${formatMonthYear(month, year)}`}
          aria-expanded={pickerOpen}
          onClick={() => {
            setPickerYear(year);
            setPickerOpen((open) => !open);
          }}
        >
          <span className="sm:hidden">{year}. {shortMonthName(month).toLowerCase()}.</span>
          <span className="hidden sm:inline">{formatMonthYear(month, year)}</span>
        </button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={nextMonth}
          className="h-10 w-9 shrink-0 lg:h-[34px] text-foreground/75"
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
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-[min(16rem,calc(100vw-2rem))] rounded-[10px] border border-[#E6E3F2] bg-white p-4 shadow-lg">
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
                <p className="text-sm font-bold leading-none tabular-nums text-[#211D33]">{pickerYear}</p>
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
                      className={`h-11 min-w-0 truncate rounded-[8px] px-1 text-[13px] font-medium leading-none transition-colors lg:h-10 ${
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
                className="mt-2 h-11 w-full rounded-[8px] text-[13px] font-bold leading-none text-[#5748D6] hover:bg-[#F4F2FE] lg:h-10"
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
            className="flex h-11 lg:h-9 min-w-0 max-w-full shrink-0 items-center gap-2 px-1 text-sm sm:px-2"
            aria-label="Felhasználói menü"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold leading-none text-primary-foreground">
              {initials}
            </div>
            <span className="hidden max-w-[160px] truncate whitespace-nowrap font-medium text-foreground md:block">
              {user?.name ?? 'Tag'}
            </span>
            <ChevronDown
              size={14}
              strokeWidth={2.5}
              className="hidden shrink-0 md:block text-muted-foreground transition-transform data-[state=open]:rotate-180"
            />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuLabel className="font-normal">
            <p className="text-sm font-bold leading-snug break-words text-[#211D33]">{user?.name}</p>
            <p className="mt-0.5 text-xs leading-snug text-[#6E6A82]">Háztartás tagja</p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            id="go-settings-btn"
            onClick={() => router.push('/settings')}
            className="gap-2.5 cursor-pointer"
          >
            <Settings size={16} className="text-muted-foreground" />
            Beállítások
          </DropdownMenuItem>
          <DropdownMenuItem
            id="logout-btn"
            onClick={() => void logout()}
            variant="destructive"
            className="gap-2.5 cursor-pointer"
          >
            <LogOut size={16} className="text-destructive" />
            Kilépés
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
