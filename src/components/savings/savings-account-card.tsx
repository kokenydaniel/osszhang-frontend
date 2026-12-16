'use client';

import classNames from 'classnames';
import { History } from 'lucide-react';
import { IconPod, StatusPill } from '@/components/design';
import { savingsItemIcon } from './savings-item-icon';
import { SavingsRowActions } from './savings-row-actions';
import { formatHUF } from '@/utils';
import type { SavingsAccount } from '@/types';
import { savingsCalculations } from '@/calculations/savings';

type SavingsAccountCardProps = {
  acc: SavingsAccount;
  convertToHUF: (amount: number, currency: string) => number;
  formatCurrencyAmount: (amount: number, currency: string) => string;
  updateSavingsAccount: (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => Promise<void>;
  deleteSavingsAccount: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onOpenLedger: (accId: number) => void;
  isReader: boolean;
};

/** Compact account row: tap opens movements, ⋮ holds switch and delete. */
export function SavingsAccountCard({
  acc,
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
    <article className="flex min-w-0 items-center gap-2 border-t border-[#DCE6F2] py-1 first:border-t-0 sm:gap-3">
      <button
        type="button"
        onClick={() => onOpenLedger(acc.id)}
        aria-label={`${acc.institution} (${disambiguator}) mozgásai`}
        title="Mozgások"
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-[10px] px-1 py-1.5 text-left transition-colors hover:bg-[#F2F5F9] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] max-sm:gap-2.5"
      >
        <IconPod icon={itemIcon.icon} tone={counted ? itemIcon.tone : 'warning'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-extrabold leading-tight text-[#13233A]" title={acc.institution}>
            {acc.institution}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-tight text-[#64748B]">
            <span>{disambiguator}</span>
            {!counted ? <StatusPill status="neutral">Nem számít bele</StatusPill> : null}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span
            className={classNames(
              'block whitespace-nowrap text-base font-extrabold leading-tight tabular-nums max-sm:text-[15px]',
              balance < 0 ? 'text-[#C62828]' : 'text-[#0B3D6E]',
            )}
          >
            {formatCurrencyAmount(balance, acc.currency)}
          </span>
          {acc.currency !== 'HUF' ? (
            <span className="mt-0.5 block whitespace-nowrap text-[12.5px] tabular-nums text-[#64748B]">
              ≈ {formatHUF(convertToHUF(balance, acc.currency))}
            </span>
          ) : null}
        </span>
      </button>
      <SavingsRowActions
        itemLabel={`${acc.institution} (${disambiguator}) számla`}
        actions={[{ label: 'Mozgások', icon: History, onSelect: () => onOpenLedger(acc.id) }]}
        counted={counted}
        onCountedChange={(checked) =>
          void updateSavingsAccount(acc.id, { count_in_savings: checked })
        }
        onDelete={() =>
          requestDelete({
            title: 'Számla törlése',
            message: `Biztosan törlöd a „${acc.institution}” (${disambiguator}) számlát (${formatCurrencyAmount(balance, acc.currency)}) és az összes mozgását? Ez a művelet nem vonható vissza.`,
            onConfirm: () => deleteSavingsAccount(acc.id),
          })
        }
        isReader={isReader}
      />
    </article>
  );
}
