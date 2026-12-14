'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { StatusPill } from './StatusPill';
import { IconPod } from './IconPod';

export interface ChoiceCardOption {
  id: string;
  label: string;
  subtitle?: string;
  description?: string;
  example?: string;
  icon: LucideIcon;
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
              'group relative overflow-hidden rounded-[10px] border p-4 text-left transition-colors',
              active
                ? 'border-[#6D5DF6] bg-[#EFEDFD]/60 ring-1 ring-[#6D5DF6]/20'
                : 'border-[#E6E3F2] bg-white hover:bg-[#F4F2FE]',
            )}
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EFEDFD] text-[#5748D6]"
              >
                <Icon size={16} strokeWidth={2.2} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 break-words text-sm font-bold text-[#211D33]">{opt.label}</p>
                  {active ? <StatusPill status="primary" size="xs">aktív</StatusPill> : null}
                </div>
                {opt.subtitle ? <p className="text-[0.7rem] text-muted-foreground font-medium mt-0.5">{opt.subtitle}</p> : null}
                {opt.description ? <p className="mt-2 text-xs text-muted-foreground/90 leading-relaxed">{opt.description}</p> : null}
                {opt.bestFor ? (
                  <p className="mt-2 text-[0.7rem] text-foreground/70 italic">{opt.bestFor}</p>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
