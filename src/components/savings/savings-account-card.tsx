'use client';

import classNames from 'classnames';
import { Wallet, History, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MiniSwitch } from '@/components/design';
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

  return (
    <article className="rounded-lg border border-border bg-card p-4 sm:p-5 flex flex-col gap-3 sm:gap-4 transition-shadow shadow-soft hover:shadow-lift overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={classNames(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-md shadow-sm',
              accent === 'primary'
                ? 'bg-gradient-to-br from-primary to-violet-500 text-primary-foreground'
                : 'bg-gradient-to-br from-rose-400 to-pink-500 text-white',
            )}
          >
            <Wallet size={15} strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground tracking-tight break-words">
              {acc.institution}
              {isDuplicateName ? (
                <span className="ml-1.5 font-medium text-muted-foreground">({disambiguator})</span>
              ) : null}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 break-words">{disambiguator}</p>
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
            className="-mr-2 -mt-2 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            aria-label={`${acc.institution} (${disambiguator}) számla törlése`}
          >
            <Trash2 size={15} />
          </button>
        ) : null}
      </div>

      <div>
        <p
          className={classNames(
            'text-xl sm:text-2xl font-semibold tracking-tight tabular-nums leading-none break-words',
            balance < 0
              ? 'text-rose-600 dark:text-rose-400'
              : accent === 'primary'
                ? 'text-primary'
                : 'text-rose-600 dark:text-rose-400',
          )}
        >
          {formatCurrencyAmount(balance, acc.currency)}
        </p>
        {acc.currency !== 'HUF' && (
          <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
            ≈ {formatHUF(convertToHUF(balance, acc.currency))}{' '}
            <span className="text-foreground/60">(árfolyamon)</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-2 border-t border-border">
        <MiniSwitch
          checked={acc.count_in_savings !== false}
          onChange={(checked) => void updateSavingsAccount(acc.id, { count_in_savings: checked })}
          label={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.label}
          title={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.title}
          disabled={isReader}
        />
        <Button
          variant="ghost"
          size="xs"
          className="min-h-11 px-3 text-xs sm:min-h-7"
          onClick={() => onOpenLedger(acc.id)}
          aria-label={`${acc.institution} (${disambiguator}) mozgásai`}
        >
          <History size={12} /> Mozgások
        </Button>
      </div>
    </article>
  );
}
