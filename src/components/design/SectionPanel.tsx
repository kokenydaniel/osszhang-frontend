'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { IconPod, type IconPodTone } from './IconPod';
import { motion } from 'motion/react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface SectionPanelProps {
  title: string;
  description?: string;
  info?: React.ReactNode;
  icon?: LucideIcon;
  tone?: IconPodTone;
  action?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}

export function SectionPanel({
  title,
  description,
  info,
  icon,
  tone = 'primary',
  action,
  badge,
  children,
  className,
  noPadding,
}: SectionPanelProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={classNames(
        'min-w-0 max-w-full rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5',
        className,
      )}
    >
      <header className="mb-3 flex min-w-0 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-2 max-sm:mb-2">
        <div className="flex min-w-0 flex-1 items-center gap-3 max-sm:gap-2.5">
          {icon && <IconPod icon={icon} tone={tone} size="sm" />}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2 [&>*]:max-w-full">
              <h2 className="inline-flex min-w-0 max-w-full items-center gap-2 text-[17px] font-bold leading-tight text-[#13233B] max-sm:text-base">
                <span className="min-w-0 truncate sm:whitespace-normal">{title}</span>
                {info && <InfoTooltip content={info} />}
              </h2>
              {badge}
            </div>
            {description && (
              <p className="mt-1 min-w-0 break-words text-[13px] leading-relaxed text-[#5A6B84] max-sm:mt-0.5 max-sm:line-clamp-1 max-sm:leading-snug">{description}</p>
            )}
          </div>
        </div>
        {action ? <div className="min-w-0 max-w-full shrink-0 [&>*]:max-w-full [&_a]:max-w-full [&_button]:max-w-full">{action}</div> : null}
      </header>
      {/* No max-w-full with noPadding: it would cancel the negative-margin bleed. */}
      <div className={classNames('section-panel-body min-w-0', noPadding ? '-mx-[22px] -mb-[22px] max-sm:-mx-3.5 max-sm:-mb-3.5' : 'max-w-full')}>
        {children}
      </div>
    </motion.section>
  );
}
