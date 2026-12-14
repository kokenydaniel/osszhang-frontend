'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, Star, Tag } from 'lucide-react';
import classNames from 'classnames';
import type { OnboardingModuleId } from '@/helpers/household-onboarding';
import { ONBOARDING_MODULE_OPTIONS } from '@/helpers/household-onboarding';

type Props = {
  householdName: string;
  categories: string[];
  personalizedCategories: string[];
  suggestedModules: OnboardingModuleId[];
  answeredCount: number;
  totalQuestions: number;
  className?: string;
};

export function OnboardingLivePreview({
  householdName,
  categories,
  personalizedCategories,
  suggestedModules,
  answeredCount,
  totalQuestions,
  className,
}: Props) {
  const progress = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const moduleLabels = ONBOARDING_MODULE_OPTIONS.filter((m) => suggestedModules.includes(m.id));

  return (
    <div
      className={classNames(
        'rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4 space-y-3',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#EFEDFD] text-[#5748D6]">
            <Sparkles size={15} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#5748D6]">Épül a háztartás</p>
            <p className="text-xs font-semibold text-foreground truncate">
              {householdName.trim() || 'A ti nevetek…'}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold tabular-nums text-[#5748D6] shrink-0">{progress}%</span>
      </div>

      <div className="h-1.5 rounded-full bg-[#E6E3F2] overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-[#6D5DF6]"
          initial={false}
          animate={{ width: `${progress}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
          <Tag size={11} />
          Kategóriák
        </div>
        <div className="flex flex-wrap gap-1.5 min-h-[1.75rem]">
          <AnimatePresence mode="popLayout">
            {categories.length === 0 ? (
              <motion.span
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-[0.65rem] text-muted-foreground italic"
              >
                Válaszolj — itt megjelennek a címkék…
              </motion.span>
            ) : (
              categories.map((cat) => {
                const isPersonalized = personalizedCategories.some(
                  (c) => c.toLowerCase() === cat.toLowerCase(),
                );
                return (
                  <motion.span
                    key={cat}
                    layout
                    initial={{ opacity: 0, scale: 0.8, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    className={classNames(
                      'inline-flex items-center gap-1 rounded-full border px-[9px] py-[2px] text-xs font-bold',
                      isPersonalized
                        ? 'border-[#E6E3F2] bg-[#EFEDFD] text-[#5748D6]'
                        : 'border-[#E6E3F2] bg-white text-[#6E6A82]',
                    )}
                  >
                    {isPersonalized && <Sparkles size={10} className="shrink-0" />}
                    {cat}
                  </motion.span>
                );
              })
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {moduleLabels.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-1.5 overflow-hidden"
          >
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
              Ajánlott modulok
            </p>
            <div className="flex flex-wrap gap-1.5">
              {moduleLabels.map((mod) => (
                <motion.span
                  key={mod.id}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#F2DCAE] bg-[#FDF0DC] px-[9px] py-[2px] text-xs font-bold text-[#9A5F04]"
                >
                  <Star size={10} className="shrink-0 fill-current" />
                  {mod.label}
                </motion.span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
