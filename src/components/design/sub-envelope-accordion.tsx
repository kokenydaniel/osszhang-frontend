'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProgressBar } from './ProgressBar';
import { StatusPill } from './StatusPill';
import { SummaryHeader } from './summary-header';
import { formatDate, formatHUF } from '@/utils';
import type { MerchantBreakdown, MerchantEntry } from '@/calculations/budget-insights';

/**
 * Shared sub-envelope (alkeret) accordion: place/merchant breakdown with
 * share bars, then the newest-first költésnapló entries, then an add
 * action. Budget envelope rows are the first consumer; the same shape
 * serves savings-goal / pocket-money / travel sub-frames later.
 *
 * Data comes from `computeMerchantBreakdown` (entries newest first,
 * refunds negative). Amounts are HUF unless `formatAmount` says
 * otherwise. Controlled (`open` + `onOpenChange`) or uncontrolled.
 */
export function SubEnvelopeAccordion({
  title = 'Költésnapló · hely szerint',
  breakdown,
  frameAmount,
  spentAmount,
  onAdd,
  addLabel = '+ Új költés',
  onEdit,
  editLabel,
  onEntryTap,
  onMerchantTap,
  actions,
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
  /** Edit the envelope/frame itself (name, frame amount, ...). */
  onEdit?: () => void;
  editLabel?: string;
  /** Tap a költésnapló entry (opens it for editing in the ledger). */
  onEntryTap?: (entry: MerchantEntry) => void;
  /** Tap a place/merchant row (opens the költésnapló). */
  onMerchantTap?: (merchant: string) => void;
  /** Extra header actions (e.g. the row ... menu), rendered before the edit button. */
  actions?: React.ReactNode;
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
    <div data-inner-card className={classNames('rounded-[10px] border border-[#E6E3F2] bg-[#FCFBFF] p-4 max-sm:p-3', className)}>
      <div className="flex min-w-0 items-center gap-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        className="flex min-h-11 min-w-0 flex-1 items-center text-left"
      >
        <SummaryHeader
          title={title}
          titleClassName="text-base text-[#211D33]"
          pills={
            <>
              <StatusPill status="primary">saját költésnapló</StatusPill>
              {frameAmount ? <StatusPill status={spent/frameAmount>=0.9?'danger':spent/frameAmount>=0.7?'warning':spent/frameAmount>=0.5?'info':'success'}>{Math.round((spent/frameAmount)*100)}%</StatusPill> : null}
            </>
          }
          amount={
            <span className="whitespace-nowrap text-right tabular-nums sm:whitespace-normal">
              <b className="text-[#211D33]">{formatAmount(spent)}</b>
              {frameAmount !== undefined ? <span className="text-[13px] text-[#6E6A82] max-sm:hidden"> / keret {formatAmount(frameAmount)}</span> : null}
            </span>
          }
          open={open}
          chevronSize={16}
        />
      </button>
      {actions}
      {onEdit ? (
        <button
          type="button"
          aria-label={editLabel ?? `${title} szerkesztése`}
          title={editLabel ?? 'Keret szerkesztése'}
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[#6E6A82] hover:bg-[#EFEDFD] hover:text-[#5748D6]"
        >
          <Pencil size={17} />
        </button>
      ) : null}
      </div>
      {frameAmount !== undefined ? (
        <>
          <div className="my-2"><ProgressBar value={spent} max={frameAmount} size="sm" tone="thresholds" /></div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] leading-snug text-[#6E6A82] max-sm:flex-nowrap max-sm:truncate">
            <span>keretből marad {formatAmount(frameAmount - spent)}</span>
            <span>{breakdown.entryCount} költés ebben a hónapban</span>
          </div>
        </>
      ) : null}

      {open ? (
        <div className="mt-2.5 flex flex-col gap-3 border-t border-dashed border-[#E6E3F2] pt-2.5">
          {breakdown.merchants.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                Hely szerint
              </p>
              <ul className="flex flex-col">
                {breakdown.merchants.map((group) => {
                  const rowClass = 'grid w-full grid-cols-[minmax(0,110px)_minmax(0,1fr)_auto] items-center gap-2.5 text-[13px] max-sm:grid-cols-[minmax(0,88px)_minmax(0,1fr)_auto]';
                  const inner = (
                    <>
                      <b className="truncate text-left text-[#211D33]">{group.merchant}</b>
                      <ProgressBar value={Math.max(0, group.amount)} max={Math.max(0, breakdown.totalSpent)} size="sm" tone="primary" />
                      <span className="whitespace-nowrap text-right font-bold tabular-nums text-[#211D33]">{formatAmount(group.amount)}{group.sharePercent !== null ? ` · ${String(group.sharePercent).replace('.', ',')}%` : ''}</span>
                    </>
                  );
                  return (
                    <li key={group.merchant}>
                      {onMerchantTap ? (
                        <button type="button" aria-label={`${group.merchant} költéseinek megnyitása`}
                          onClick={(e) => { e.stopPropagation(); onMerchantTap(group.merchant); }}
                          className={classNames(rowClass, 'min-h-11 rounded-[8px] px-1 hover:bg-[#F4F2FE]')}>
                          {inner}
                        </button>
                      ) : (
                        <div className={classNames(rowClass, 'min-h-11 py-2')}>{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Még nincs rögzített költés ebben a keretben.</p>
          )}

          {breakdown.chronologicalEntries.length > 0 ? (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                Költések dátum szerint
              </p>
              <ul className="flex flex-col divide-y divide-[#E6E3F2]">
                {breakdown.chronologicalEntries.map((entry) => {
                  const rowClass = 'grid w-full grid-cols-[minmax(84px,auto)_minmax(0,1fr)_auto] items-center gap-2.5 text-[13px] max-sm:grid-cols-[minmax(76px,auto)_minmax(0,1fr)_auto] max-sm:gap-2';
                  const inner = (
                    <>
                      <span className="whitespace-nowrap text-left font-bold tabular-nums text-[#6E6A82]">{formatDate(entry.date)}</span>
                      <span className="min-w-0 truncate text-left font-bold text-[#211D33]" title={entry.reason}>{entry.reason}</span>
                      <span
                        className={classNames(
                          'shrink-0 whitespace-nowrap font-semibold tabular-nums',
                          entry.spentAmount < 0 ? 'text-[#177A4C]' : 'text-[#211D33]',
                        )}
                      >
                        {entry.spentAmount < 0
                          ? `+${formatAmount(Math.abs(entry.spentAmount))}`
                          : `−${formatAmount(entry.spentAmount)}`}
                      </span>
                    </>
                  );
                  return (
                    <li key={entry.id} className="border-b border-[#E6E3F2] last:border-0">
                      {onEntryTap ? (
                        <button type="button" aria-label={`${entry.reason} költés szerkesztése`}
                          onClick={(e) => { e.stopPropagation(); onEntryTap(entry); }}
                          className={classNames(rowClass, 'min-h-11 rounded-[8px] px-1 hover:bg-[#F4F2FE]')}>
                          {inner}
                        </button>
                      ) : (
                        <div className={classNames(rowClass, 'min-h-11 py-2')}>{inner}</div>
                      )}
                    </li>
                  );
                })}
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
              {addLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
