'use client';

import { ChevronDown, Coins, PiggyBank, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import { useSessionOpenIds } from './pocket-money-disclosure';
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
  const [openIds, toggleOpen] = useSessionOpenIds('movements');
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
        const open = openIds.has(row.id);
        return (
          <li key={row.id} className="py-1 first:pt-0 last:pb-0">
            <button
              type="button"
              onClick={() => toggleOpen(row.id)}
              aria-expanded={open}
              aria-label={`${row.memberLabel} ${POCKET_MONEY_ENTRY_LABELS[row.entryType]} tétel részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
              className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left max-sm:min-h-[64px] max-sm:flex-nowrap max-sm:py-2.5"
            >
              <IconPod icon={style.icon} tone={style.tone} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-[#211D33]">{row.memberLabel}</span>
                <span className="hidden truncate text-xs tabular-nums text-[#6E6A82] max-sm:block">
                  {POCKET_MONEY_ENTRY_LABELS[row.entryType]} · {formatDate(row.entryDate)}
                  {row.note ? ` · ${row.note}` : ''}
                </span>
              </span>
              <span className="max-sm:hidden">
                <StatusPill status={style.pill}>{POCKET_MONEY_ENTRY_LABELS[row.entryType]}</StatusPill>
              </span>
              <b
                className={classNames(
                  'shrink-0 whitespace-nowrap text-[15px] tabular-nums',
                  isNeg ? 'text-[#DE3B4B]' : 'text-[#177A4C]',
                )}
              >
                {isNeg ? '−' : '+'}
                {formatTransactionAmount(Math.abs(row.amount), row.currency, exchangeRates)}
              </b>
              <ChevronDown size={16} aria-hidden className={classNames('shrink-0 text-[#6E6A82] transition-transform', open && 'rotate-180')} />
            </button>
            {open ? (
              <div className="flex flex-wrap items-center gap-3 pb-3 pl-11 pr-1 max-sm:pl-1">
                <PocketMoneyAvatar
                  iconId={rosterMember?.icon ?? DEFAULT_POCKET_MONEY_ICON_ID}
                  size="sm"
                  stickerColor={rosterMember?.stickerColor}
                  iconColor={rosterMember?.iconColor}
                />
                <p className="min-w-0 flex-1 break-words text-xs text-[#6E6A82]">
                  <span className="whitespace-nowrap tabular-nums">{formatDate(row.entryDate)}</span>
                  {row.note ? ` · ${row.note}` : ''}
                </p>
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
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
