'use client';

import classNames from 'classnames';
import { motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'ai';

interface AccentPanelProps {
  tone?: Tone;
  icon?: LucideIcon;
  title?: React.ReactNode;
  titleInfo?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  glow?: boolean;
}

const styles: Record<Tone, { surface: string; iconBg: string }> = {
  primary: { surface: 'border-[#D9E2EF] bg-[#E3EEF9]/60', iconBg: 'bg-white text-[#125E9F]' },
  ai: { surface: 'border-[#D9E2EF] bg-[#E3EEF9]/60', iconBg: 'bg-white text-[#125E9F]' },
  success: { surface: 'border-[#D9E2EF] bg-[#E7F6EE]/60', iconBg: 'bg-white text-[#177A4C]' },
  warning: { surface: 'border-[#F2DCAE] bg-[#FDF0DC]', iconBg: 'bg-white text-[#9A5F04]' },
  danger: { surface: 'border-[#D9E2EF] bg-[#FDEBEC]/60', iconBg: 'bg-white text-[#B42332]' },
  info: { surface: 'border-[#D9E2EF] bg-[#E8F1FC]/60', iconBg: 'bg-white text-[#1F5FA8]' },
};

export function AccentPanel({
  tone = 'primary',
  icon: Icon,
  title,
  titleInfo,
  description,
  action,
  children,
  className,
}: AccentPanelProps) {
  const s = styles[tone];
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={classNames(
        'relative overflow-hidden rounded-[10px] border p-[22px] max-sm:p-3.5',
        s.surface,
        className,
      )}
    >
      <div className="relative">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {Icon && (
                  <div className={classNames('flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]', s.iconBg)}>
                    <Icon size={18} strokeWidth={2} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  {title && (
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-[#13233B] leading-snug">
                      {title}
                      {titleInfo && <InfoTooltip content={titleInfo} />}
                    </h3>
                  )}
                  {description && <p className="text-[13px] leading-relaxed text-[#5A6B84] mt-1 max-sm:line-clamp-2 max-sm:leading-snug">{description}</p>}
                </div>
              </div>
              {action && <div className="min-w-0 max-w-full [&_a]:max-w-full [&_button]:max-w-full">{action}</div>}
            </div>
            {children && <div className="mt-3 text-sm leading-relaxed text-[#13233B] max-sm:mt-2">{children}</div>}
          </div>
      </div>
    </motion.section>
  );
}
