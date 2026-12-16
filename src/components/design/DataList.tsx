'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import React from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface DataListProps {
  children: React.ReactNode;
  className?: string;
  bordered?: boolean;
}

export function DataList({ children, className, bordered = true }: DataListProps) {
  return (
    <div
      data-inner-card={bordered || undefined}
      className={classNames(
        'flex flex-col divide-y divide-[#D9E2EF]',
        bordered && 'rounded-[10px] border border-[#D9E2EF] bg-white overflow-hidden',
        className,
      )}
    >
      {children}
    </div>
  );
}

interface DataRowProps {
  icon?: LucideIcon | React.ReactElement;
  iconTone?: 'primary' | 'success' | 'danger' | 'warning' | 'info' | 'neutral';
  leading?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  className?: string;
  interactive?: boolean;
  highlight?: boolean;
}

const iconToneClass = {
  primary: 'bg-[#E3EEF9] text-[#125E9F]',
  success: 'bg-[#E7F6EE] text-[#177A4C]',
  danger: 'bg-[#FDEBEC] text-[#B42332]',
  warning: 'bg-[#FDF0DC] text-[#9A5F04]',
  info: 'bg-[#E8F1FC] text-[#1F5FA8]',
  neutral: 'bg-[#E3EEF9] text-[#125E9F]',
};

export function DataRow({
  icon: IconProp,
  iconTone = 'neutral',
  leading,
  title,
  subtitle,
  meta,
  trailing,
  actions,
  onClick,
  className,
  interactive,
  highlight,
}: DataRowProps) {
  const isClickable = !!onClick || interactive;

  let iconNode: React.ReactNode = leading ?? null;
  if (!leading && IconProp) {
    if (React.isValidElement(IconProp)) {
      iconNode = IconProp;
    } else {
      const Icon = IconProp as LucideIcon;
      iconNode = (
        <div className={classNames('flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]', iconToneClass[iconTone])}>
          <Icon size={18} strokeWidth={2} />
        </div>
      );
    }
  }

  return (
    <div
      onClick={onClick}
      className={classNames(
        'flex min-h-11 items-center gap-3 px-4 py-3 transition-colors min-w-0 max-sm:gap-2.5 max-sm:px-3.5 max-sm:py-2.5',
        isClickable && 'cursor-pointer hover:bg-muted/40',
        highlight && 'bg-primary/[0.04]',
        className,
      )}
    >
      {iconNode}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-bold leading-snug text-[#13233B] truncate">{title}</div>
        {subtitle && <div className="text-xs leading-snug text-[#5A6B84] mt-0.5 truncate">{subtitle}</div>}
      </div>
      {meta && <div className="hidden sm:flex flex-col items-end gap-0.5 shrink-0 text-xs text-muted-foreground">{meta}</div>}
      {trailing && <div className="min-w-0 max-w-[50%] break-words text-right tabular-nums max-sm:shrink-0 max-sm:whitespace-nowrap">{trailing}</div>}
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
    </div>
  );
}

interface DataListSectionProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  info?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function Section({ title, description, info, action, children, className, delay = 0 }: DataListSectionProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: delay / 1000, ease: [0.22, 1, 0.36, 1] }}
      className={classNames('flex flex-col gap-3', className)}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em] leading-snug text-[#5A6B84]">
                {title}
                {info && <InfoTooltip content={info} />}
              </h2>
            )}
            {description && (
              <p className="text-[13px] leading-relaxed text-[#5A6B84] mt-1">{description}</p>
            )}
          </div>
          {action && <div className="min-w-0 max-w-full [&_a]:max-w-full [&_button]:max-w-full">{action}</div>}
        </div>
      )}
      {children}
    </motion.section>
  );
}
