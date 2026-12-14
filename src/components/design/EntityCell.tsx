'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { IconPod, type IconPodTone } from './IconPod';

interface EntityCellProps {
  icon: LucideIcon;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  tone?: IconPodTone;
  size?: 'sm' | 'md';
  solidIcon?: boolean;
  className?: string;
  wrap?: boolean;
}

export function EntityCell({
  icon,
  title,
  subtitle,
  badge,
  tone = 'neutral',
  size = 'sm',
  solidIcon = false,
  className,
  wrap = false,
}: EntityCellProps) {
  return (
    <div className={classNames('flex items-center gap-3 min-w-0', className)}>
      <IconPod icon={icon} tone={tone} size={size === 'sm' ? 'sm' : 'md'} solid={solidIcon} />
      <div className="min-w-0 flex-1">
        <div className={classNames('font-bold text-sm leading-snug text-[#211D33] flex items-center gap-2', wrap ? 'flex-wrap' : 'truncate')}>
          <span className={classNames(wrap ? 'whitespace-normal break-words leading-snug' : 'truncate')}>{title}</span>
          {badge}
        </div>
        {subtitle ? <div className={classNames('text-xs leading-snug text-[#6E6A82] mt-0.5', wrap ? 'whitespace-normal break-words line-clamp-2' : 'truncate')}>{subtitle}</div> : null}
      </div>
    </div>
  );
}
