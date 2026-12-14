'use client';

import classNames from 'classnames';
import { formatDate, formatHUF, sortByEntryDateDesc } from '@/utils';
import { EmptyState } from './EmptyState';

export interface LedgerHistoryItem {
  id: number;
  reason: string;
  date: string;
  amount: number;
}

interface LedgerHistoryPanelProps {
  items?: LedgerHistoryItem[];
  heading?: string;
  emptyText?: string;
  editingId?: number | null;
  formatAmount?: (amount: number) => string;
  actions?: (item: LedgerHistoryItem) => React.ReactNode;
  rowFooter?: (item: LedgerHistoryItem) => React.ReactNode;
}

export function LedgerHistoryPanel({
  items,
  heading = 'Korábbi tételek',
  emptyText = 'Még nincsenek tételek.',
  editingId,
  formatAmount = formatHUF,
  actions,
  rowFooter,
}: LedgerHistoryPanelProps) {
  return (
    <div className="border-t border-[#E6E3F2] pt-4">
      <p className="text-xs font-bold uppercase tracking-[0.06em] leading-snug text-[#6E6A82] mb-3">
        {heading}
      </p>
      <div className="flex flex-col gap-1.5 max-h-[280px] overflow-y-auto overscroll-contain">
        {!items || items.length === 0 ? (
          <EmptyState variant="compact" title={emptyText} />
        ) : (
          sortByEntryDateDesc(items, (item) => item.date, (item) => item.id)
            .map((item) => (
              <div
                key={item.id}
                className={classNames(
                  'bg-white border border-[#E6E3F2] rounded-[10px] px-4 py-3',
                  editingId === item.id && 'ring-1 ring-[#6D5DF6]/30 bg-[#EFEDFD]/60',
                )}
              >
                <div className="flex min-h-11 justify-between items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-snug text-[#211D33] truncate">{item.reason}</p>
                    <p className="mt-0.5 text-xs leading-snug text-[#6E6A82] tabular-nums">{formatDate(item.date)}</p>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <p
                      className={classNames(
                        'whitespace-nowrap text-sm font-bold leading-snug tabular-nums',
                        item.amount >= 0 ? 'text-[#177A4C]' : 'text-[#B42332]',
                      )}
                    >
                      {item.amount >= 0 ? '+' : ''}
                      {formatAmount(item.amount)}
                    </p>
                    {actions?.(item)}
                  </div>
                </div>
                {rowFooter ? <div className="mt-2 border-t border-[#E6E3F2] pt-2">{rowFooter(item)}</div> : null}
              </div>
            ))
        )}
      </div>
    </div>
  );
}
