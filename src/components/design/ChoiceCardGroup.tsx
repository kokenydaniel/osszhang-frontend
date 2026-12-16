'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { StatusPill } from './StatusPill';

export interface ChoiceCardOption {
  id: string;
  label: string;
  subtitle?: string;
  description?: string;
  example?: string;
  icon: LucideIcon;
  /** Legacy, ignored: icon pods are flat solid tints now. */
  gradient?: string;
  bestFor?: string;
}

interface ChoiceCardGroupProps {
  value: string;
  onChange: (value: string) => void;
  options: ChoiceCardOption[];
  className?: string;
}

export function ChoiceCardGroup({ value, onChange, options, className }: ChoiceCardGroupProps) {
  return (
    <div className={classNames('grid grid-cols-1 md:grid-cols-2 gap-3', className)}>
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={classNames(
              'group relative min-h-11 overflow-hidden rounded-[10px] border p-4 text-left transition-colors',
              active
                ? 'border-[#1673C4] bg-[#E3EEF9]/60 ring-1 ring-[#1673C4]/20'
                : 'border-[#D9E2EF] bg-white hover:bg-[#EEF4FB]',
            )}
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]"
              >
                <Icon size={18} strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#13233B]">{opt.label}</p>
                  {active ? <StatusPill status="primary" size="xs">aktív</StatusPill> : null}
                </div>
                {opt.subtitle ? <p className="text-xs leading-snug text-[#5A6B84] font-medium mt-0.5">{opt.subtitle}</p> : null}
                {opt.description ? <p className="mt-2 text-[13px] text-[#5A6B84] leading-relaxed">{opt.description}</p> : null}
                {opt.bestFor ? (
                  <p className="mt-2 text-xs leading-snug text-[#5A6B84] italic">{opt.bestFor}</p>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
