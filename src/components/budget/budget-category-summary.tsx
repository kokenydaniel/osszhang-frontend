import classNames from 'classnames';
import { calcPercent, formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { ProgressBar, SectionPanel } from '@/components/design';
import { Tag } from 'lucide-react';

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
  const maxValue = categoryData.length > 0 ? Math.max(...categoryData.map((d) => d.value)) : 0;

  return (
    <SectionPanel
      title="Kategória összegzés"
      info={HELP.budget.categorySummary}
      description="Tárgyhavi kiadások · a százalék az összes kiadáshoz viszonyít"
      icon={Tag}
      tone="primary"
      noPadding
      className="shadow-soft h-fit"
    >
      {categoryData.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-6 px-4">Még nincs adat.</p>
      ) : (
        <>
          {categoryData.map((c, i) => {
            const color = categoryColor?.(c.name);
            return (
            <div
              key={c.name}
              className={classNames('px-4 py-2.5 group hover:bg-muted/30 transition-colors', i > 0 && 'border-t border-border')}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-xs font-medium text-foreground inline-flex items-center gap-1.5">
                  <span
                    className={classNames('h-1.5 w-1.5 rounded-full shrink-0', !color && 'bg-primary')}
                    style={color ? { backgroundColor: color } : undefined}
                  />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-foreground">
                  {formatHUF(c.value)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <ProgressBar
                    value={c.value}
                    max={maxValue}
                    tone="gradient"
                    barStyle={color ? { backgroundColor: color } : undefined}
                  />
                </div>
                <span className="shrink-0 whitespace-nowrap text-[0.65rem] tabular-nums text-muted-foreground">
                  {calcPercent(c.value, totalProjectedExpense)}% az összes kiadásból
                </span>
              </div>
            </div>
          );
          })}
          <div className="flex justify-between items-center px-4 py-3 border-t-2 border-border bg-muted/40">
            <span className="text-[0.7rem] font-semibold uppercase tracking-wider">Összesen</span>
            <span className="text-sm font-semibold text-primary tabular-nums">{formatHUF(totalProjectedExpense)}</span>
          </div>
        </>
      )}
    </SectionPanel>
  );
}
