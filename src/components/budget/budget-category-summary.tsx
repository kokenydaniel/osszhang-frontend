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
      <p className="mb-2 text-[13px] text-[#6E6A82]">Mire megy el a pénz ebben a hónapban. {HELP.budget.categorySummary}</p>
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
              className={classNames('py-2', i > 0 && 'border-t border-[#E6E3F2]')}
            >
              <div className="flex min-w-0 flex-col gap-y-1 sm:flex-row sm:items-center sm:justify-between sm:gap-x-3">
                <span className="inline-flex min-w-0 items-center gap-3 text-sm font-bold text-[#211D33] sm:flex-1">
                  <span
                    className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]"
                    style={color ? { color } : undefined}
                  ><Icon size={18} /></span>
                  <span className="min-w-0 break-normal [overflow-wrap:normal] hyphens-none">{c.name}</span>
                </span>
                <b className="shrink-0 whitespace-nowrap pl-[46px] tabular-nums text-[#211D33] sm:pl-0">
                  {formatHUF(c.value)}
                </b>
              </div>
              <div className="my-1.5"><ProgressBar value={c.value} max={totalProjectedExpense} size="md" tone="primary" /></div>
              <div className="text-[13px] text-[#6E6A82]">{calcPercent(c.value, totalProjectedExpense)}% az összes kiadásból</div>
            </div>
          );
          })}
        </>
      )}
    </BudgetCollapsibleSection>
  );
}
