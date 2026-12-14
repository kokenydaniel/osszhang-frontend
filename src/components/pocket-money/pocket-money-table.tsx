'use client';

import { Coins, PiggyBank, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import classNames from 'classnames';
import { EmptyState, IconPod, RowActions, StatusPill, type IconPodTone } from '@/components/design';
import { pocketMoneyCalculations, POCKET_MONEY_ENTRY_LABELS } from '@/calculations/pocket-money';
import type { PocketMoneyEntry, PocketMoneyEntryType, PocketMoneyRosterMember } from '@/types/pocket-money';
import { formatTransactionAmount } from '@/utils/money';
import { formatDate } from '@/utils/dates';
import { sortByEntryDateDesc } from '@/utils';
import { DEFAULT_POCKET_MONEY_ICON_ID } from '@/config/pocket-money-icons';
import { findRosterMemberByKey } from '@/settings/pocket-money';
import { PocketMoneyAvatar } from './pocket-money-avatar';

export type PocketMoneyTableProps = {
  entries: PocketMoneyEntry[];
  roster: PocketMoneyRosterMember[];
  exchangeRates: Record<string, number>;
  isReader: boolean;
  onEdit: (entry: PocketMoneyEntry) => void;
  onDelete: (id: number) => void;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
};

const TYPE_STYLE: Record<
  PocketMoneyEntryType,
  { icon: typeof PiggyBank; tone: IconPodTone; pill: 'success' | 'warning' | 'info' }
> = {
  allowance: { icon: PiggyBank, tone: 'success', pill: 'success' },
  expense: { icon: ShoppingBag, tone: 'warning', pill: 'warning' },
  adjustment: { icon: SlidersHorizontal, tone: 'info', pill: 'info' },
};

export function PocketMoneyTable({
  entries,
  roster,
  exchangeRates,
  isReader,
  onEdit,
  onDelete,
  requestDelete,
}: PocketMoneyTableProps) {
  if (entries.length === 0) {
    return (
      <div className="flex min-h-[220px] items-center justify-center">
        <EmptyState
          icon={Coins}
          title="Nincs tétel"
          description="Ebben a szűrésben nincs mozgás. Válassz másik családtagot, vagy add hozzá az első tételt."
        />
      </div>
    );
  }

  const sorted = sortByEntryDateDesc(entries, (row) => row.entryDate, (row) => row.id);

  return (
    <ul className="divide-y divide-[#E6E3F2]">
      {sorted.map((row) => {
        const style = TYPE_STYLE[row.entryType];
        const rosterMember = findRosterMemberByKey(roster, row.memberUserId, row.memberLabel);
        const signed = pocketMoneyCalculations.signedAmount(row);
        const isNeg = signed < 0;
        return (
          <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-1 last:pb-0">
            <IconPod icon={style.icon} tone={style.tone} />
            <PocketMoneyAvatar
              iconId={rosterMember?.icon ?? DEFAULT_POCKET_MONEY_ICON_ID}
              size="sm"
              stickerColor={rosterMember?.stickerColor}
              iconColor={rosterMember?.iconColor}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#211D33]">{row.memberLabel}</p>
              <p className="truncate text-xs text-[#6E6A82]">
                <span className="whitespace-nowrap tabular-nums">{formatDate(row.entryDate)}</span>
                {row.note ? ` · ${row.note}` : ''}
              </p>
            </div>
            <StatusPill status={style.pill}>{POCKET_MONEY_ENTRY_LABELS[row.entryType]}</StatusPill>
            <span
              className={classNames(
                'shrink-0 whitespace-nowrap text-[15px] font-extrabold tabular-nums',
                isNeg ? 'text-[#DE3B4B]' : 'text-[#177A4C]',
              )}
            >
              {isNeg ? '−' : '+'}
              {formatTransactionAmount(Math.abs(row.amount), row.currency, exchangeRates)}
            </span>
            {!isReader ? (
              <RowActions
                onEdit={() => onEdit(row)}
                onDelete={() =>
                  requestDelete({
                    title: 'Tétel törlése',
                    message: `Biztosan törlöd: „${row.memberLabel} – ${POCKET_MONEY_ENTRY_LABELS[row.entryType]}"?`,
                    onConfirm: () => onDelete(row.id),
                  })
                }
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
