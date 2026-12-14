'use client';

import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';

type InsightTone = 'info' | 'success' | 'warning' | 'danger' | 'ai';

interface InsightBannerProps {
  tone?: InsightTone;
  icon?: LucideIcon;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const toneStyles: Record<InsightTone, { container: string; icon: string; title: string }> = {
  info: {
    container: 'border-[#E6E3F2] bg-[#E8F1FC]/60',
    icon: 'text-[#1F5FA8] bg-[#E8F1FC]',
    title: 'text-[#211D33]',
  },
  success: {
    container: 'border-[#E6E3F2] bg-[#E7F6EE]/60',
    icon: 'text-[#177A4C] bg-[#E7F6EE]',
    title: 'text-[#211D33]',
  },
  warning: {
    container: 'border-[#F2DCAE] bg-[#FDF0DC]/60',
    icon: 'text-[#9A5F04] bg-[#FDF0DC]',
    title: 'text-[#211D33]',
  },
  danger: {
    container: 'border-[#E6E3F2] bg-[#FDEBEC]/60',
    icon: 'text-[#B42332] bg-[#FDEBEC]',
    title: 'text-[#211D33]',
  },
  ai: {
    container: 'border-[#E6E3F2] bg-[#EFEDFD]/60',
    icon: 'text-[#5748D6] bg-[#EFEDFD]',
    title: 'text-[#211D33]',
  },
};

export function InsightBanner({ tone = 'info', icon: Icon, title, children, action, className }: InsightBannerProps) {
  const styles = toneStyles[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={classNames(
        'flex items-start gap-3 rounded-[10px] border px-4 py-3',
        styles.container,
        className,
      )}
    >
      {Icon && (
        <div className={classNames('flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] mt-0.5', styles.icon)}>
          <Icon size={14} strokeWidth={2.2} />
        </div>
      )}
      <div className="flex-1 min-w-0 text-sm">
        {title && <div className={classNames('font-bold leading-tight', styles.title)}>{title}</div>}
        {children && <div className={classNames('text-[#6E6A82] mt-1 text-[13px]', title ? 'leading-relaxed' : undefined)}>{children}</div>}
      </div>
      {action && <div className="min-w-0 max-w-full [&_a]:max-w-full [&_button]:max-w-full">{action}</div>}
    </motion.div>
  );
}
