'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { IconPod, type IconPodTone } from './IconPod';
import { metricLabelClassName } from './metric-label';
import { motion } from 'motion/react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface StatCardProps {
  label: string;
  value: string;
  info?: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  tone?: IconPodTone;
  variant?: 'default' | 'danger' | 'success';
  className?: string;
  delay?: number;
}

const variantValueClass: Record<NonNullable<StatCardProps['variant']>, string> = {
  default: 'text-foreground',
  danger: 'text-rose-700',
  success: 'text-emerald-700',
};

export function StatCard({
  label,
  value,
  info,
  hint,
  icon,
  tone = 'primary',
  variant = 'default',
  className,
  delay = 0,
}: StatCardProps) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: delay / 1000, ease: [0.22, 1, 0.36, 1] }}
      className={classNames(
        'relative rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-3 transition-colors',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <IconPod icon={icon} tone={tone} size="sm" />
        <span className={metricLabelClassName('inline-flex', 'min-w-0', 'items-center', 'gap-1', 'text-right')}>
          <span className="min-w-0 truncate sm:whitespace-normal">{label}</span>
          {info && <InfoTooltip content={info} label={`${label} – további információ`} />}
        </span>
      </div>
      <p className={classNames('mt-3 break-normal [overflow-wrap:normal] hyphens-none text-base min-[400px]:text-lg font-extrabold tabular-nums tracking-tight leading-tight max-sm:mt-2 max-sm:whitespace-nowrap sm:text-2xl', variantValueClass[variant])}>
        {value}
      </p>
      {hint && <p className="mt-2 text-xs sm:text-[13px] leading-snug text-[#6E6A82] max-sm:mt-1 max-sm:line-clamp-1">{hint}</p>}
    </motion.article>
  );
}
