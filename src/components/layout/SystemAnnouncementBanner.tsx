'use client';

import { Info, AlertTriangle, AlertOctagon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import classNames from 'classnames';
import { useAuthStore } from '@/stores/useAuthStore';
import type { SystemAnnouncementType } from '@/types/admin';

const toneStyles: Record<
  SystemAnnouncementType,
  { container: string; icon: string; text: string; badge: string }
> = {
  info: {
    container: 'border-[#E6E3F2] bg-[#E8F1FC]',
    icon: 'text-[#1F5FA8]',
    text: 'text-[#211D33]',
    badge: 'bg-white text-[#1F5FA8]',
  },
  warning: {
    container: 'border-[#F2DCAE] bg-[#FDF0DC]',
    icon: 'text-[#9A5F04]',
    text: 'text-[#211D33]',
    badge: 'bg-white text-[#9A5F04]',
  },
  danger: {
    container: 'border-[#E6E3F2] bg-[#FDEBEC]',
    icon: 'text-[#B42332]',
    text: 'text-[#211D33]',
    badge: 'bg-white text-[#B42332]',
  },
};

const toneIcons = {
  info: Info,
  warning: AlertTriangle,
  danger: AlertOctagon,
} as const;

const toneLabels: Record<SystemAnnouncementType, string> = {
  info: 'Rendszerüzenet',
  warning: 'Figyelmeztetés',
  danger: 'Sürgős üzenet',
};

export function SystemAnnouncementBanner() {
  const announcement = useAuthStore((state) => state.user?.system_announcement);

  return (
    <AnimatePresence initial={false}>
      {announcement ? (
        <motion.div
          key={announcement.id}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={classNames('w-full border-b px-4 py-3 lg:px-[26px]', toneStyles[announcement.type].container)}
          role="status"
          aria-live="polite"
        >
          <div className="mx-auto flex max-w-[1320px] items-start gap-3">
            {(() => {
              const Icon = toneIcons[announcement.type];
              return (
                <div
                  className={classNames(
                    'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]',
                    toneStyles[announcement.type].badge,
                  )}
                >
                  <Icon size={18} className={toneStyles[announcement.type].icon} />
                </div>
              );
            })()}
            <div className="min-w-0 flex-1 pt-[3px] space-y-1">
              <p className={classNames('text-[11px] font-bold uppercase tracking-[0.06em] leading-snug', toneStyles[announcement.type].icon)}>
                {toneLabels[announcement.type]}
              </p>
              <p className={classNames('text-sm leading-relaxed font-bold', toneStyles[announcement.type].text)}>
                {announcement.message}
              </p>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
