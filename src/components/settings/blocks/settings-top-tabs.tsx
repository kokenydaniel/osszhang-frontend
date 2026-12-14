'use client';

import type { LucideIcon } from 'lucide-react';
import classNames from 'classnames';
import { SegmentedControl } from '@/components/design';

export interface SettingsTabItem {
  id: string;
  label: string;
  icon: LucideIcon;
  hint?: string;
}

export function SettingsTopTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: SettingsTabItem[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="w-full min-w-0">
      {/* Mobile: one scrollable tab row, labels never wrap or squeeze. */}
      <nav aria-label="Beállítások szekciói" className="flex gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:hidden">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id as T)}
              aria-current={isActive ? 'page' : undefined}
              className={classNames(
                'flex min-h-11 shrink-0 flex-col items-start justify-center gap-0.5 whitespace-nowrap rounded-[10px] border px-3.5 py-2 text-left transition-colors max-sm:px-3',
                isActive
                  ? 'border-[#6D5DF6] bg-[#EFEDFD] text-[#211D33] ring-1 ring-[#6D5DF6]'
                  : 'border-[#E6E3F2] bg-white text-[#211D33] hover:bg-[#EFEDFD]/60',
              )}
            >
              <span className="flex items-center gap-2 whitespace-nowrap text-sm font-bold">
                <Icon
                  size={16}
                  strokeWidth={2.2}
                  className={isActive ? 'text-[#5748D6]' : 'text-[#6E6A82]'}
                  aria-hidden
                />
                {tab.label}
              </span>
              {tab.hint ? (
                <span className="whitespace-nowrap text-xs leading-snug text-[#6E6A82] max-sm:hidden">{tab.hint}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <SegmentedControl
        className="hidden md:flex w-full max-w-3xl"
        layoutId="settings-main-tabs"
        value={active}
        onChange={onChange}
        options={tabs.map((tab) => ({
          value: tab.id as T,
          label: tab.label,
          icon: tab.icon,
        }))}
      />
    </div>
  );
}
