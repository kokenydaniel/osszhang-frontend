'use client';

import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { useSessionOpen } from './pocket-money-disclosure';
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
  const [open, toggleOpen] = useSessionOpen(`member-${m.memberKey}`);
  const spendingShare = pocketMoneyCalculations.memberSpendingShare(m);
  const fmt = (amount: number) => pocketMoneyCalculations.formatAmount(amount, m.currency);

  return (
    <article
      className={classNames(
        'flex flex-col overflow-hidden rounded-[10px] border bg-white transition-colors',
        active ? 'border-[#1673C4] ring-1 ring-[#1673C4]' : 'border-[#D9E2EF] hover:border-[#1673C4]/50',
      )}
    >
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label={`${m.memberLabel} részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
        className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 p-4 text-left hover:bg-[#EEF4FB] max-sm:min-h-[64px] max-sm:flex-nowrap max-sm:px-3 max-sm:py-2.5 sm:px-[22px]"
      >
        <PocketMoneyAvatar
          iconId={m.icon}
          size="md"
          active={active}
          stickerColor={m.stickerColor}
          iconColor={m.iconColor}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold text-[#13233B]">{m.memberLabel}</span>
          <span className="hidden text-xs tabular-nums text-[#5A6B84] max-sm:block">
            {[
              m.allowanceTotal > 0 ? `kiosztva ${fmt(m.allowanceTotal)}` : null,
              m.expenseTotal > 0 ? `elköltve ${fmt(m.expenseTotal)}` : null,
              active ? 'kiválasztva' : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'nincs mozgás ebben a hónapban'}
          </span>
        </span>
        <span className={m.balance < 0 ? undefined : 'max-sm:hidden'}>
          <StatusPill status={m.balance < 0 ? 'danger' : active ? 'primary' : 'success'} dot>
            {m.balance < 0 ? 'Mínuszban' : active ? 'Kiválasztva' : 'Rendben'}
          </StatusPill>
        </span>
        <b
          className={classNames(
            'shrink-0 whitespace-nowrap text-[15px] tabular-nums',
            m.balance >= 0 ? 'text-[#13233B]' : 'text-[#DE3B4B]',
          )}
        >
          {fmt(m.balance)}
        </b>
        <ChevronDown
          size={16}
          aria-hidden
          className={classNames('shrink-0 text-[#5A6B84] transition-transform', open && 'rotate-180')}
        />
      </button>
      {!open && spendingShare !== null ? (
        <div className="hidden px-3 pb-2.5 pl-[58px] max-sm:block" aria-hidden>
          <ProgressBar value={spendingShare} max={100} size="sm" tone="thresholds" />
        </div>
      ) : null}

      {open ? (
        <div className="border-t border-[#D9E2EF] p-4 sm:px-[22px]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84] max-sm:hidden">
            Egyenleg (összesen)
          </p>
          <p
            className={classNames(
              'break-words text-[28px] font-extrabold leading-tight tabular-nums max-sm:hidden',
              m.balance >= 0 ? 'text-[#13233B]' : 'text-[#DE3B4B]',
            )}
          >
            {fmt(m.balance)}
          </p>
          <p className="text-xs text-[#5A6B84]">Hónap elején: {fmt(m.openingBalance)}</p>
            </div>
            <PocketMoneyAvatar
              iconId={m.icon}
              variant="sticker"
              active={active}
              stickerColor={m.stickerColor}
              iconColor={m.iconColor}
            />
          </div>

          {spendingShare !== null ? (
            <div className="mt-3">
              <ProgressBar value={spendingShare} max={100} size="md" tone="thresholds" />
              <p className="mt-1 text-xs text-[#5A6B84]">
                Havi költés a kiosztás {Math.round(spendingShare)}%-a
              </p>
            </div>
          ) : null}

          <dl className="mt-3 space-y-1 border-t border-[#D9E2EF] pt-3 text-[13px]">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">Ebben a hónapban</p>
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
              <dt className="text-[#5A6B84]">Kiosztva</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[#13233B]">{fmt(m.allowanceTotal)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
              <dt className="text-[#5A6B84]">Elköltve</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-[#13233B]">{fmt(m.expenseTotal)}</dd>
            </div>
            {m.adjustmentTotal > 0 ? (
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-[#5A6B84]">Korrekció</dt>
                <dd className="whitespace-nowrap font-semibold tabular-nums text-[#13233B]">{fmt(m.adjustmentTotal)}</dd>
              </div>
            ) : null}
            {m.interestTotal > 0 ? (
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
                <dt className="text-[#5A6B84]">Kamat</dt>
                <dd className="whitespace-nowrap font-semibold tabular-nums text-[#125E9F]">{fmt(m.interestTotal)}</dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#D9E2EF] pt-3">
            <Button
              type="button"
              variant={active ? 'outline' : 'default'}
              size="sm"
              className="min-h-11"
              aria-pressed={active}
              onClick={onSelect}
            >
              {active ? 'Szűrés kikapcsolása' : 'Tételek szűrése rá'}
            </Button>
            {canEdit && onEdit ? (
              <Button type="button" variant="ghost" size="sm" className="min-h-11 gap-1.5 text-xs text-[#5A6B84] hover:text-[#13233B]" onClick={onEdit}>
                <Pencil size={13} />
                Szerkesztés
              </Button>
            ) : null}
            {canEdit && onDelete ? (
              <Button type="button" variant="ghost" size="sm" className="min-h-11 gap-1.5 text-xs text-[#5A6B84] hover:text-[#DE3B4B]" onClick={onDelete}>
                <Trash2 size={13} />
                Törlés
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
