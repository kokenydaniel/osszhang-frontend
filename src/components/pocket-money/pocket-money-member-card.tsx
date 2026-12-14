'use client';

import { Pencil, Trash2 } from 'lucide-react';
import classNames from 'classnames';
import { Button } from '@/components/ui/button';
import { ProgressBar, StatusPill } from '@/components/design';
import { pocketMoneyCalculations } from '@/calculations/pocket-money';
import type { PocketMoneyDisplayMember } from '@/types/pocket-money';
import { PocketMoneyAvatar } from './pocket-money-avatar';

type PocketMoneyMemberCardProps = {
  member: PocketMoneyDisplayMember;
  active: boolean;
  canEdit?: boolean;
  onSelect: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function PocketMoneyMemberCard({
  member,
  active,
  canEdit,
  onSelect,
  onEdit,
  onDelete,
}: PocketMoneyMemberCardProps) {
  const m = member;
  const spendingShare = pocketMoneyCalculations.memberSpendingShare(m);
  const fmt = (amount: number) => pocketMoneyCalculations.formatAmount(amount, m.currency);

  return (
    <article
      className={classNames(
        'flex flex-col overflow-hidden rounded-[10px] border bg-white transition-colors',
        active ? 'border-[#6D5DF6] ring-1 ring-[#6D5DF6]' : 'border-[#E6E3F2] hover:border-[#6D5DF6]/50',
      )}
    >
      <button type="button" onClick={onSelect} aria-pressed={active} className="flex w-full flex-1 gap-4 p-[22px] pb-4 text-left max-sm:p-4 max-sm:pb-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[15px] font-bold text-[#211D33]">{m.memberLabel}</span>
            <StatusPill status={m.balance < 0 ? 'danger' : active ? 'primary' : 'success'} dot>
              {m.balance < 0 ? 'Mínuszban' : active ? 'Kiválasztva' : 'Rendben'}
            </StatusPill>
          </p>
          <p className="mt-2 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
            Egyenleg (összesen)
          </p>
          <p
            className={classNames(
              'break-words text-[28px] font-extrabold leading-tight tabular-nums max-sm:text-2xl',
              m.balance >= 0 ? 'text-[#211D33]' : 'text-[#DE3B4B]',
            )}
          >
            {fmt(m.balance)}
          </p>
          <p className="text-xs text-[#6E6A82]">Hónap elején: {fmt(m.openingBalance)}</p>

          {spendingShare !== null ? (
            <div className="mt-3">
              <ProgressBar value={spendingShare} max={100} size="md" tone="thresholds" />
              <p className="mt-1 text-xs text-[#6E6A82]">
                Havi költés a kiosztás {Math.round(spendingShare)}%-a
              </p>
            </div>
          ) : null}

          <dl className="mt-3 space-y-1 border-t border-[#E6E3F2] pt-3 text-[13px]">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">Ebben a hónapban</p>
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
              <dt className="text-[#6E6A82]">Kiosztva</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[#211D33]">{fmt(m.allowanceTotal)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
              <dt className="text-[#6E6A82]">Elköltve</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[#211D33]">{fmt(m.expenseTotal)}</dd>
            </div>
            {m.adjustmentTotal > 0 ? (
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-[#6E6A82]">Korrekció</dt>
                <dd className="whitespace-nowrap font-semibold tabular-nums text-[#211D33]">{fmt(m.adjustmentTotal)}</dd>
              </div>
            ) : null}
            {m.interestTotal > 0 ? (
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-[#6E6A82]">Kamat</dt>
                <dd className="whitespace-nowrap font-semibold tabular-nums text-[#5748D6]">{fmt(m.interestTotal)}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        <div className="flex shrink-0 flex-col items-center justify-start">
          <PocketMoneyAvatar
            iconId={m.icon}
            variant="sticker"
            active={active}
            stickerColor={m.stickerColor}
            iconColor={m.iconColor}
          />
        </div>
      </button>

      {canEdit && (onEdit || onDelete) ? (
        <div className="flex items-center justify-end gap-1 border-t border-[#E6E3F2] bg-[#EFEDFD]/60 px-3 py-2">
          {onEdit ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 gap-1.5 text-xs text-[#6E6A82] hover:text-[#211D33]"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              <Pencil size={13} />
              Szerkesztés
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 gap-1.5 text-xs text-[#6E6A82] hover:text-[#DE3B4B]"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
            >
              <Trash2 size={13} />
              Törlés
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
