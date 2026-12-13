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
      {/* Mobile: all sections visible as a 2-column list instead of a hidden dropdown. */}
      <nav aria-label="Beállítások szekciói" className="grid grid-cols-2 gap-2 md:hidden">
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
                'flex min-h-11 flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors',
                isActive
                  ? 'border-primary/50 bg-primary/10 text-foreground ring-1 ring-primary/30'
                  : 'border-border bg-card text-foreground hover:bg-muted/40',
              )}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Icon
                  size={16}
                  strokeWidth={2.2}
                  className={isActive ? 'text-primary' : 'text-muted-foreground'}
                  aria-hidden
                />
                {tab.label}
              </span>
              {tab.hint ? (
                <span className="text-xs leading-snug text-muted-foreground">{tab.hint}</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <SegmentedControl
        className="hidden md:flex w-full max-w-full"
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
