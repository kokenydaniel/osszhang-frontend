'use client';

import classNames from 'classnames';
import { History, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IconPod, MiniSwitch, StatusPill } from '@/components/design';
import { savingsItemIcon } from './savings-item-icon';
import { formatHUF } from '@/utils';
import { SAVINGS_INCLUDE_IN_SUMMARY_SWITCH } from './savings-ui';
import type { SavingsAccount } from '@/types';
import { savingsCalculations } from '@/calculations/savings';

type SavingsAccountCardProps = {
  acc: SavingsAccount;
  accent: 'primary' | 'rose';
  /** Same institution name appears more than once in this section. */
  isDuplicateName?: boolean;
  convertToHUF: (amount: number, currency: string) => number;
  formatCurrencyAmount: (amount: number, currency: string) => string;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
};

export function SavingsAccountCard({
  acc,
  accent,
  isDuplicateName = false,
  convertToHUF,
  formatCurrencyAmount,
  updateSavingsAccount,
  deleteSavingsAccount,
  requestDelete,
  onOpenLedger,
  isReader,
}: SavingsAccountCardProps) {
  const balance = savingsCalculations.computeBalance(acc);
  const disambiguator = `${acc.owner} · ${acc.currency}`;
  const itemIcon = savingsItemIcon(acc.institution, 'account', acc.currency);
  const counted = acc.count_in_savings !== false;

  return (
    <article className="flex flex-col gap-4 overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:gap-2 max-sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <IconPod icon={itemIcon.icon} tone={accent === 'rose' ? 'danger' : itemIcon.tone} />
          <div className="min-w-0">
            <h3 className="break-words text-[15px] font-bold text-[#211D33]">
              {acc.institution}
              {isDuplicateName ? (
                <span className="ml-1.5 font-medium text-[#6E6A82]">({disambiguator})</span>
              ) : null}
            </h3>
            <p className="mt-0.5 break-words text-[13px] text-[#6E6A82]">{disambiguator}</p>
          </div>
        </div>
        {!isReader ? (
          <button
            type="button"
            onClick={() =>
              requestDelete({
                title: 'Számla törlése',
                message: `Biztosan törlöd a „${acc.institution}” (${disambiguator}) számlát és az összes mozgást? Ez a művelet nem vonható vissza.`,
                onConfirm: () => deleteSavingsAccount(acc.id),
              })
            }
            className="-mr-2 -mt-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[8px] text-[#6E6A82] transition-colors hover:bg-[#FDEBEC] hover:text-[#B42332]"
            aria-label={`${acc.institution} (${disambiguator}) számla törlése`}
          >
            <Trash2 size={15} />
          </button>
        ) : null}
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82] max-sm:hidden">Egyenleg</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <p
            className={classNames(
              'whitespace-nowrap text-[21px] font-extrabold leading-tight tabular-nums max-sm:text-[17px]',
              balance < 0 ? 'text-[#DE3B4B]' : 'text-[#211D33]',
            )}
          >
            {formatCurrencyAmount(balance, acc.currency)}
          </p>
          <span className={counted ? 'max-sm:hidden' : undefined}>
            <StatusPill status={counted ? 'success' : 'neutral'} dot>
              {counted ? 'Számít a megtakarításba' : 'Nem számít bele'}
            </StatusPill>
          </span>
        </div>
        {acc.currency !== 'HUF' && (
          <p className="mt-1.5 text-[13px] tabular-nums text-[#6E6A82]">
            ≈ {formatHUF(convertToHUF(balance, acc.currency))} (árfolyamon)
          </p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#E6E3F2] pt-3 max-sm:pt-2">
        <MiniSwitch
          checked={counted}
          onChange={(checked) => void updateSavingsAccount(acc.id, { count_in_savings: checked })}
          label={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.label}
          title={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.title}
          disabled={isReader}
        />
        <Button
          variant="ghost"
          size="xs"
          className="min-h-11 flex-1 px-3 text-xs sm:min-h-7 sm:flex-none"
          onClick={() => onOpenLedger(acc.id)}
          aria-label={`${acc.institution} (${disambiguator}) mozgásai`}
        >
          <History size={12} /> Mozgások
        </Button>
      </div>
    </article>
  );
}
