import classNames from 'classnames';
import { calcPercent, formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { ProgressBar } from '@/components/design';
import { BudgetCollapsibleSection } from './budget-collapsible-section';
import { budgetCategoryIcon } from './category-icon';

type CategoryRow = { name: string; value: number };

type BudgetCategorySummaryProps = {
  categoryData: CategoryRow[];
  totalProjectedExpense: number;
  categoryColor?: (name: string) => string | undefined;
};

export function BudgetCategorySummary({
  categoryData,
  totalProjectedExpense,
  categoryColor,
}: BudgetCategorySummaryProps) {
  
  return (
    <BudgetCollapsibleSection
      storageKey="category-summary"
      title="Kategória összegzés"
      totalLabel={formatHUF(totalProjectedExpense)}
      statusLabel={`${categoryData.length} kategória`}
    >
      <p className="mb-2 text-[13px] text-[#5A6B84] max-sm:line-clamp-1">Mire megy el a pénz ebben a hónapban. {HELP.budget.categorySummary}</p>
      {categoryData.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-6 px-4">Még nincs adat.</p>
      ) : (
        <>
          {categoryData.map((c, i) => {
            const color = categoryColor?.(c.name);
            const Icon = budgetCategoryIcon(c.name);
            return (
            <div
              key={c.name}
              className={classNames('py-2 max-sm:py-1.5', i > 0 && 'border-t border-[#D9E2EF]')}
            >
              <div className="flex min-w-0 flex-row items-center justify-between gap-x-3">
                <span className="inline-flex min-w-0 flex-1 items-center gap-3 text-sm font-bold text-[#13233B] max-sm:gap-2.5">
                  <span
                    className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]"
                    style={color ? { color } : undefined}
                  ><Icon size={18} /></span>
                  <span className="min-w-0 truncate sm:whitespace-normal">{c.name}</span>
                </span>
                <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                  {formatHUF(c.value)}
                </b>
              </div>
              <div className="mt-1.5 flex items-center gap-2.5">
                <div className="min-w-0 flex-1"><ProgressBar value={c.value} max={totalProjectedExpense} size="md" tone="primary" /></div>
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-[#5A6B84]">
                  {calcPercent(c.value, totalProjectedExpense)}%<span className="max-sm:hidden"> az összes kiadásból</span>
                </span>
              </div>
            </div>
          );
          })}
        </>
      )}
    </BudgetCollapsibleSection>
  );
}
