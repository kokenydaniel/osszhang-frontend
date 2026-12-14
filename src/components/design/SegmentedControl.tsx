'use client';

import { useId } from 'react';
import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

export type SegmentTone = 'positive' | 'negative' | 'primary' | 'accent';

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
  description?: string;
  tone?: SegmentTone;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
  layoutId?: string;
  animated?: boolean;
  variant?: 'compact' | 'choice';
  equalWidth?: boolean;
  nowrap?: boolean;
}

const toneStyles: Record<
  SegmentTone,
  { active: string; icon: string; ring: string }
> = {
  positive: {
    active: 'border-[#177A4C] bg-[#E7F6EE] text-[#211D33]',
    icon: 'bg-[#E7F6EE] text-[#177A4C]',
    ring: 'ring-[#177A4C]/20',
  },
  negative: {
    active: 'border-[#B42332] bg-[#FDEBEC] text-[#211D33]',
    icon: 'bg-[#FDEBEC] text-[#B42332]',
    ring: 'ring-[#B42332]/20',
  },
  primary: {
    active: 'border-[#6D5DF6] bg-[#EFEDFD] text-[#211D33]',
    icon: 'bg-[#EFEDFD] text-[#5748D6]',
    ring: 'ring-[#6D5DF6]/20',
  },
  accent: {
    active: 'border-[#6D5DF6] bg-[#EFEDFD] text-[#211D33]',
    icon: 'bg-[#EFEDFD] text-[#5748D6]',
    ring: 'ring-[#6D5DF6]/20',
  },
};

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  size = 'md',
  className,
  layoutId,
  animated = true,
  variant = 'compact',
  equalWidth = true,
  nowrap = false,
}: SegmentedControlProps<T>) {
  const autoLayoutId = useId();
  const pillLayoutId = layoutId ?? `segmented-pill${autoLayoutId}`;

  if (variant === 'choice') {
    return (
      <div
        role="tablist"
        className={classNames(
          'grid gap-2 w-full',
          options.length <= 2 ? 'grid-cols-2' : 'grid-cols-1 min-[400px]:grid-cols-3',
          className,
        )}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          const Icon = opt.icon;
          const tone = opt.tone ?? 'primary';
          const styles = toneStyles[tone];
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(opt.value)}
              className={classNames(
                'relative flex min-h-11 min-w-0 flex-col items-center gap-2 rounded-[10px] border px-2 py-3.5 sm:px-3 text-center transition-colors touch-manipulation',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
                active
                  ? classNames(styles.active, styles.ring, 'ring-1')
                  : 'border-[#E6E3F2] bg-white text-[#6E6A82] hover:bg-[#F4F2FE] hover:text-[#211D33]',
              )}
            >
              {Icon && (
                <span
                  className={classNames(
                    'flex h-[34px] w-[34px] items-center justify-center rounded-[11px] transition-colors',
                    active ? styles.icon : 'bg-[#F4F2FE] text-[#6E6A82]',
                  )}
                >
                  <Icon size={18} strokeWidth={2} />
                </span>
              )}
              <span className={classNames('min-w-0 break-words text-sm font-bold leading-tight', active && 'text-inherit')}>
                {opt.label}
              </span>
              {opt.description && (
                <span
                  className={classNames(
                    'text-xs leading-snug max-w-[11rem]',
                    active ? 'text-[#6E6A82]' : 'text-[#6E6A82]',
                  )}
                >
                  {opt.description}
                </span>
              )}
              {opt.count !== undefined && (
                <span className="absolute top-2 right-2 rounded-full bg-[#EFEDFD] px-[9px] py-[2px] text-xs font-bold leading-[18px] text-[#5748D6] tabular-nums">
                  {opt.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      className={classNames(
        'relative flex max-w-full items-center gap-1.5 px-0.5 py-0.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        equalWidth ? 'w-full sm:inline-flex sm:w-auto' : 'inline-flex',
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        const tone = opt.tone;
        const styles = tone ? toneStyles[tone] : null;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={classNames(
              'relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border font-semibold leading-none transition-colors touch-manipulation',
              equalWidth ? 'flex-1 basis-auto' : 'flex-none',
              size === 'sm' ? 'h-11 px-3 text-[13px] sm:h-9' : 'h-11 px-4 text-sm sm:h-10',
              nowrap && 'px-4',
              active
                ? styles
                  ? classNames(styles.active, 'border-0 shadow-none')
                  : 'border-[#6D5DF6] text-white'
                : 'border-[#E6E3F2] bg-white text-[#211D33] hover:bg-[#F4F2FE]',
            )}
          >
            {active &&
              (animated ? (
                <motion.span
                  layoutId={pillLayoutId}
                  transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                  className={classNames(
                    'absolute inset-0 rounded-full bg-[#6D5DF6]',
                    styles && 'border-transparent',
                  )}
                />
              ) : (
                <span
                  className={classNames(
                    'absolute inset-0 rounded-full bg-[#6D5DF6]',
                    styles && classNames(styles.active, 'border'),
                  )}
                />
              ))}
            {Icon && (
              <Icon
                size={size === 'sm' ? 14 : 16}
                strokeWidth={2.2}
                className={classNames('relative shrink-0', active && styles?.icon && 'text-inherit')}
              />
            )}
            <span className="relative whitespace-nowrap">{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={classNames(
                  'relative rounded-full px-[9px] py-[2px] text-xs font-bold leading-[18px] tabular-nums',
                  active ? 'bg-white/20 text-white' : 'bg-[#EFEDFD] text-[#5748D6]',
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
