'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { IconPod, type IconPodTone } from './IconPod';

interface AssetCardProps {
  icon: LucideIcon;
  iconTone?: IconPodTone;
  iconClassName?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  value: React.ReactNode;
  inactive?: boolean;
  onDelete?: () => void;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
}

export function AssetCard({
  icon,
  iconTone = 'primary',
  iconClassName,
  title,
  subtitle,
  value,
  inactive,
  onDelete,
  footer,
  children,
  className,
}: AssetCardProps) {
  return (
    <motion.article
      layout={false}
      className={classNames(
        'rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5 flex flex-col gap-4 max-sm:gap-2.5 overflow-hidden',
        inactive && 'opacity-60',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          {iconClassName ? (
            <div className={classNames('flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]', iconClassName)}>
              {(() => {
                const Icon = icon;
                return <Icon size={18} strokeWidth={2} />;
              })()}
            </div>
          ) : (
            <IconPod icon={icon} tone={iconTone} size="sm" solid />
          )}
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-snug text-[#13233B] truncate">{title}</h3>
            {subtitle ? <p className="text-xs leading-snug text-[#5A6B84] mt-0.5 truncate">{subtitle}</p> : null}
          </div>
        </div>
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-destructive"
            aria-label="Törlés"
          >
            <Trash2 size={16} />
          </button>
        ) : null}
      </div>
      <div className="min-w-0 break-words">{value}</div>
      {children}
      {footer ? <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#D9E2EF]">{footer}</div> : null}
    </motion.article>
  );
}
