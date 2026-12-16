'use client';

import classNames from 'classnames';
import { Lightbulb } from 'lucide-react';
import { SectionPanel } from '@/components/design';
import { HELP } from '@/config/help';
import type { BudgetYearInsight } from '@/calculations/budget-year';

const valueClass: Record<BudgetYearInsight['tone'], string> = {
  default: 'text-[#0B3D6E]',
  primary: 'text-[#1673C4]',
  success: 'text-emerald-700',
  warning: 'text-amber-700',
  danger: 'text-rose-600',
};

/** Compact rows with the formula under each title, not large cards. */
export function BudgetYearInsightsPanel({ insights }: { insights: BudgetYearInsight[] }) {
  if (insights.length === 0) return null;

  return (
    <SectionPanel
      title="Éves tanulságok"
      description="Kompakt sorok, minden számnál ott a képlet"
      icon={Lightbulb}
      tone="primary"
      info={HELP.budget.yearInsights}
      className="shadow-soft"
    >
      <div className="grid grid-cols-1 gap-x-8 lg:grid-cols-2">
        {insights.map((item) => (
          <div
            key={item.title}
            className="flex min-w-0 items-start justify-between gap-4 border-b border-[#EDF2F8] py-2.5 last:border-b-0 lg:[&:nth-last-child(2)]:border-b-0"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#13233B]">{item.title}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{item.hint}</p>
            </div>
            <p
              className={classNames(
                'shrink-0 whitespace-nowrap text-right text-[15px] font-extrabold tabular-nums',
                valueClass[item.tone],
              )}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </SectionPanel>
  );
}
