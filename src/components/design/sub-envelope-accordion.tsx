'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { MoreHorizontal, MoreVertical, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ProgressBar } from './ProgressBar';
import { SummaryHeader } from './summary-header';
import { formatDate, formatHUF } from '@/utils';
import { frameRemainingText } from '@/utils/frame-label';
import type { MerchantBreakdown, MerchantEntry } from '@/calculations/budget-insights';

/**
 * Shared sub-envelope (alkeret) accordion: place/merchant breakdown with
 * share bars, then the newest-first költésnapló entries, then an add
 * action. Budget envelope rows are the first consumer; the same shape
 * serves savings-goal / pocket-money sub-frames later.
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
  addLabel = 'Új költés',
  onEdit,
  editLabel,
  onEntryTap,
  onEntryDelete,
  onDelete,
  deleteLabel,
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
  /** Delete a költésnapló entry (caller confirms first). */
  onEntryDelete?: (entry: MerchantEntry) => void;
  /** Delete the envelope/frame itself (caller confirms first). */
  onDelete?: () => void;
  deleteLabel?: string;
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
    <div
      data-inner-card
      className={classNames(
        'rounded-[11px] border bg-white p-3 max-sm:p-2.5',
        open ? 'border-2 border-[#1673C4] bg-[#F7FBFF]' : 'border-[#D9E2EF]',
        className,
      )}
    >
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
          titleClassName="text-base text-[#13233B]"
          subtitle={
            frameAmount !== undefined
              ? `${breakdown.entryCount} költés · ${frameRemainingText(frameAmount - spent, formatAmount)}${open ? ' · nyitva' : ''}`
              : `${breakdown.entryCount} költés${open ? ' · nyitva' : ''}`
          }
          amount={
            <span className="whitespace-nowrap text-right tabular-nums sm:whitespace-normal">
              <b className="text-[#13233B]">{formatAmount(spent)}</b>
              {frameAmount !== undefined ? <span className="text-[13px] text-[#5A6B84] max-sm:hidden"> / keret {formatAmount(frameAmount)}</span> : null}
            </span>
          }
          open={open}
          chevronSize={16}
        />
      </button>
      {actions}
      {onAdd ? (
        <button
          type="button"
          aria-label={addLabel}
          title={addLabel}
          onClick={(e) => { e.stopPropagation(); onAdd(); }}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#1673C4] text-white hover:bg-[#0B3D6E] focus-visible:outline-3 focus-visible:outline-[#9CC8EE]"
        >
          <Plus size={19} aria-hidden />
        </button>
      ) : null}
      {onEdit || onDelete ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`${title} keret műveletei`}
              title="Keret műveletei"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[#D9E2EF] bg-white text-[#5A6B84] hover:bg-[#E3EEF9] hover:text-[#13233B]"
            >
              <MoreHorizontal size={19} aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {onEdit ? (
              <DropdownMenuItem onSelect={() => onEdit()}>
                <Pencil aria-hidden /> {editLabel ?? 'Keret szerkesztése'}
              </DropdownMenuItem>
            ) : null}
            {onAdd ? (
              <DropdownMenuItem onSelect={() => onAdd()}>
                <Plus aria-hidden /> Új költés
              </DropdownMenuItem>
            ) : null}
            {onDelete ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete()}>
                  <Trash2 aria-hidden /> {deleteLabel ?? 'Keret törlése'}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      </div>
      {frameAmount !== undefined ? (
        <>
          <div className="my-2"><ProgressBar value={spent} max={frameAmount} size="sm" tone="frame" ariaLabel={`${title}: ${formatAmount(spent)} a ${formatAmount(frameAmount)} keretből`} /></div>
        </>
      ) : null}

      {open ? (
        <div className="mt-2 flex flex-col gap-2 border-t border-dashed border-[#D9E2EF] pt-2">
          {breakdown.merchants.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">
                Hely szerint
              </p>
              <ul className="flex flex-col">
                {breakdown.merchants.map((group) => {
                  const rowClass = 'grid w-full grid-cols-[minmax(0,110px)_minmax(0,1fr)_auto] items-center gap-2.5 text-[13px] max-sm:grid-cols-[minmax(0,88px)_minmax(0,1fr)_auto]';
                  const inner = (
                    <>
                      <b className="truncate text-left text-[#13233B]">{group.merchant}</b>
                      <ProgressBar value={Math.max(0, group.amount)} max={Math.max(0, breakdown.totalSpent)} size="sm" tone="primary" />
                      <span className="whitespace-nowrap text-right font-bold tabular-nums text-[#13233B]">{formatAmount(group.amount)}{group.sharePercent !== null ? ` · ${String(group.sharePercent).replace('.', ',')}%` : ''}</span>
                    </>
                  );
                  return (
                    <li key={group.merchant}>
                      {onMerchantTap ? (
                        <button type="button" aria-label={`${group.merchant} költéseinek megnyitása`}
                          onClick={(e) => { e.stopPropagation(); onMerchantTap(group.merchant); }}
                          className={classNames(rowClass, 'min-h-11 rounded-[8px] px-1 hover:bg-[#EEF4FB]')}>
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
              <p className="mb-1 text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">
                Költések dátum szerint
              </p>
              <ul className="flex flex-col divide-y divide-[#D9E2EF]">
                {breakdown.chronologicalEntries.map((entry) => {
                  const rowClass = 'grid min-w-0 flex-1 grid-cols-[minmax(84px,auto)_minmax(0,1fr)_auto_auto] items-center gap-2.5 text-[13px] max-sm:grid-cols-[minmax(76px,auto)_minmax(0,1fr)_auto] max-sm:gap-2';
                  const inner = (
                    <>
                      <span className="whitespace-nowrap text-left font-bold tabular-nums text-[#5A6B84]">{formatDate(entry.date)}</span>
                      <span className="min-w-0 truncate text-left font-bold text-[#13233B]" title={entry.reason}>{entry.reason}</span>
                      <span
                        className={classNames(
                          'shrink-0 whitespace-nowrap font-semibold tabular-nums',
                          entry.spentAmount < 0 ? 'text-[#177A4C]' : 'text-[#13233B]',
                        )}
                      >
                        {entry.spentAmount < 0
                          ? `+${formatAmount(Math.abs(entry.spentAmount))}`
                          : `−${formatAmount(entry.spentAmount)}`}
                      </span>
                      <Pencil size={14} aria-hidden className="text-[#1673C4] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 max-sm:hidden" />
                    </>
                  );
                  return (
                    <li key={entry.id} className="flex min-w-0 items-center border-b border-[#D9E2EF] last:border-0">
                      {onEntryTap ? (
                        <button type="button" aria-label={`${entry.reason} költés szerkesztése`}
                          title="Költés szerkesztése"
                          onClick={(e) => { e.stopPropagation(); onEntryTap(entry); }}
                          className={classNames(rowClass, 'group min-h-11 rounded-[8px] px-1 text-left hover:bg-[#EEF4FB]')}>
                          {inner}
                        </button>
                      ) : (
                        <div className={classNames(rowClass, 'min-h-11 py-2')}>{inner}</div>
                      )}
                      {onEntryTap || onEntryDelete ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={`${entry.reason} költés műveletei`}
                              title="Költés műveletei"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#5A6B84] hover:bg-[#E3EEF9] hover:text-[#13233B]"
                            >
                              <MoreVertical size={17} aria-hidden />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-60">
                            {onEntryTap ? (
                              <>
                                <DropdownMenuItem onSelect={() => onEntryTap(entry)}>
                                  <Pencil aria-hidden /> Szerkesztés
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => onEntryTap(entry)}>
                                  <Receipt aria-hidden /> Nyugta / csatolmányok
                                </DropdownMenuItem>
                              </>
                            ) : null}
                            {onEntryDelete ? (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onSelect={() => onEntryDelete(entry)}>
                                  <Trash2 aria-hidden /> Törlés
                                </DropdownMenuItem>
                              </>
                            ) : null}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

        </div>
      ) : null}
    </div>
  );
}
