'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from './ProgressBar';
import { formatDate, formatHUF } from '@/utils';
import type { MerchantBreakdown } from '@/calculations/budget-insights';

/**
 * Shared sub-envelope (alkeret) accordion: place/merchant breakdown with
 * share bars, then the chronological költésnapló entries, then an add
 * action. Budget envelope rows are the first consumer; the same shape
 * serves savings-goal / pocket-money / travel sub-frames later.
 *
 * Data comes from `computeMerchantBreakdown` (entries already in date
 * order, refunds negative). Amounts are HUF unless `formatAmount` says
 * otherwise. Controlled (`open` + `onOpenChange`) or uncontrolled.
 */
export function SubEnvelopeAccordion({
  title = 'Költésnapló · hely szerint',
  breakdown,
  frameAmount,
  spentAmount,
  onAdd,
  addLabel = 'Költés rögzítése',
  open: openProp,
  onOpenChange,
  defaultOpen = false,
  formatAmount = formatHUF,
  className,
}: {
  title?: string;
  breakdown: MerchantBreakdown;
  /** Frame (keret) the spent amount is measured against, when known. */
  frameAmount?: number;
  spentAmount?: number;
  onAdd?: () => void;
  addLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  formatAmount?: (amount: number) => string;
  className?: string;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;
  const toggle = () => {
    const next = !open;
    if (openProp === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const spent = spentAmount ?? breakdown.totalSpent;

  return (
    <div className={classNames('rounded-lg border border-border bg-muted/20', className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left"
      >
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
          <ChevronDown
            size={14}
            aria-hidden
            className={classNames('shrink-0 text-primary transition-transform', open && 'rotate-180')}
          />
          <span className="truncate">{title}</span>
          <span className="shrink-0 font-normal text-muted-foreground">
            {breakdown.entryCount} költés
          </span>
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
          {formatAmount(spent)}
          {frameAmount !== undefined ? (
            <span className="font-normal text-muted-foreground"> / {formatAmount(frameAmount)}</span>
          ) : null}
        </span>
      </button>

      {open ? (
        <div className="flex flex-col gap-4 border-t border-border px-3 py-3">
          {breakdown.merchants.length > 0 ? (
            <div>
              <p className="mb-2 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                Hely szerint
              </p>
              <ul className="flex flex-col gap-2">
                {breakdown.merchants.map((group) => (
                  <li key={group.merchant}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate font-medium text-foreground">
                        {group.merchant}
                        <span className="ml-1.5 font-normal text-muted-foreground">
                          {group.entryCount}×
                          {group.sharePercent !== null
                            ? ` · ${String(group.sharePercent).replace('.', ',')}%`
                            : ''}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        {formatAmount(group.amount)}
                      </span>
                    </div>
                    <ProgressBar
                      value={Math.max(0, group.amount)}
                      max={Math.max(0, breakdown.totalSpent)}
                      tone="primary"
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Még nincs rögzített költés ebben a keretben.</p>
          )}

          {breakdown.chronologicalEntries.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                Költésnapló · dátum szerint
              </p>
              <ul className="flex flex-col divide-y divide-border">
                {breakdown.chronologicalEntries.map((entry) => (
                  <li key={entry.id} className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatDate(entry.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-foreground">{entry.reason}</span>
                    <span
                      className={classNames(
                        'shrink-0 font-semibold tabular-nums',
                        entry.spentAmount < 0 ? 'text-emerald-600' : 'text-foreground',
                      )}
                    >
                      {entry.spentAmount < 0
                        ? `−${formatAmount(Math.abs(entry.spentAmount))} visszatérítés`
                        : formatAmount(entry.spentAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {onAdd ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 self-start gap-1.5"
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
              }}
            >
              <Plus size={13} aria-hidden /> {addLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
