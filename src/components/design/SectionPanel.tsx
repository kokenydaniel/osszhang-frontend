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
        'min-w-0 max-w-full rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4',
        className,
      )}
    >
      <header className="mb-3 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          {icon && <IconPod icon={icon} tone={tone} size="sm" />}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2 [&>*]:max-w-full">
              <h2 className="inline-flex min-w-0 max-w-full items-center gap-2 text-[17px] font-bold leading-tight text-[#211D33]">
                <span className="min-w-0 break-words">{title}</span>
                {info && <InfoTooltip content={info} />}
              </h2>
              {badge}
            </div>
            {description && (
              <p className="mt-1 min-w-0 break-words text-[13px] leading-relaxed text-[#6E6A82]">{description}</p>
            )}
          </div>
        </div>
        {action ? <div className="min-w-0 max-w-full shrink-0 max-sm:w-full [&>*]:max-w-full [&_a]:max-w-full [&_button]:max-w-full">{action}</div> : null}
      </header>
      {/* No max-w-full with noPadding: it would cancel the negative-margin bleed. */}
      <div className={classNames('min-w-0', noPadding ? '-mx-[22px] -mb-[22px] max-sm:-mx-4 max-sm:-mb-4' : 'max-w-full')}>
        {children}
      </div>
    </motion.section>
  );
}
