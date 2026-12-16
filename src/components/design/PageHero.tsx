'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

interface PageHeroProps {
  eyebrow?: string;
  title: string;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}

export function PageHero({ eyebrow, title, subtitle, icon: Icon, action, meta, className }: PageHeroProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={classNames(
        'flex scroll-mt-20 flex-col gap-3 pb-2 max-sm:gap-2 max-sm:pb-0 sm:gap-4 lg:flex-row lg:items-end lg:justify-between',
        !action && !meta && 'max-sm:hidden',
        className,
      )}
    >
      <h1 className="sr-only sm:hidden">{title}</h1>
      <div className="hidden items-center gap-3 min-w-0 sm:flex">
        {Icon && (
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]">
            <Icon size={18} strokeWidth={2} />
          </div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-xs font-bold uppercase tracking-[0.06em] leading-snug text-[#5A6B84]">{eyebrow}</p>
          )}
          <h1 className="break-words text-[1.375rem] font-semibold leading-tight tracking-tight text-foreground sm:text-2xl md:text-[28px]">
            {title}
          </h1>
          {subtitle && (
            <div className="mt-1.5 text-sm leading-relaxed text-foreground/70">{subtitle}</div>
          )}
        </div>
      </div>
      {(action || meta) && (
        <div className="flex min-w-0 max-w-full flex-row flex-wrap items-center gap-2 lg:shrink-0 lg:flex-col lg:items-end [&>*]:max-w-full [&_a]:min-h-11 [&_button]:min-h-11">
          {meta}
          {action}
        </div>
      )}
    </motion.section>
  );
}
