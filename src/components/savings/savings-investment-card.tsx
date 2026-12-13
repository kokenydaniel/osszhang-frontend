'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { motion } from 'motion/react';
import { ChevronDown, Sparkles, Trash2, Pencil, X, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusPill, MiniSwitch, ObjectDetails, type DetailGroup, metricLabelClassName } from '@/components/design';
import { formatHUF, formatDate } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
import { SAVINGS_INCLUDE_IN_SUMMARY_SWITCH } from './savings-ui';
import { canEditHousehold } from '@/utils/household-role';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Investment } from '@/types';

type SavingsInvestmentCardProps = {
  inv: Investment;
  getInvestmentValue: (inv: Investment) => {
    totalValue: number;
    accruedInterest: number;
    daysPassed: number;
  };
  updateInvestment: (id: number, data: Partial<Omit<Investment, 'id'>>) => Promise<void>;
  deleteInvestment: (id: number) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
  onEditDetails?: (inv: Investment) => void;
  isReader: boolean;
};

export function SavingsInvestmentCard({
  inv,
  getInvestmentValue,
  updateInvestment,
  deleteInvestment,
  requestDelete,
  onEditDetails,
  isReader,
}: SavingsInvestmentCardProps) {
  const [editingValue, setEditingValue] = useState(false);
  const [valueInput, setValueInput] = useState('');
  const [editingPayout, setEditingPayout] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutDate, setPayoutDate] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);

  const { totalValue, accruedInterest, daysPassed } = getInvestmentValue(inv);
  const supplementalRows = savingsCalculations.getInvestmentCardSupplementalRows(inv);

  const startEditValue = () => {
    if (!canEditHousehold(useAuthStore.getState().user)) return;
    setValueInput(
      inv.currentValue ? String(inv.currentValue) : String(Math.round(totalValue)),
    );
    setEditingValue(true);
  };

  const saveValue = () => {
    const newVal = Number(valueInput);
    if (!Number.isFinite(newVal) || newVal < 0) return;

    void updateInvestment(inv.id, { currentValue: newVal });
    setEditingValue(false);
  };

  const savePayout = () => {
    void updateInvestment(inv.id, {
      nextPayoutAmount: Number(payoutAmount),
      nextPayoutDate: payoutDate || null,
    });
    setEditingPayout(false);
  };

  const detailGroups: DetailGroup[] = [
    {
      items: [
        { label: 'Tőke', value: formatHUF(inv.principalAmount) },
        {
          label: 'Éves kamat',
          value: `${inv.annualInterestRate.toLocaleString('hu-HU', { maximumFractionDigits: 2 })}%`,
        },
        ...supplementalRows.map((row) => ({
          label: row.date && row.label === 'Következő kamat'
            ? `${row.label} (${row.date.replace(/-/g, '.')})`
            : row.label,
          value: row.amount != null ? (
            <span
              className={
                row.amount < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : row.label.includes('Lejárat')
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-400'
              }
            >
              {row.label === 'Következő kamat' && row.amount > 0 ? '+' : ''}
              {formatHUF(row.amount)}
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">{row.hint}</span>
          ),
        })),
        {
          label: `Hozam (${daysPassed} nap)`,
          value: (
            <span className={accruedInterest >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
              {accruedInterest >= 0 ? '+' : ''}
              {formatHUF(accruedInterest)}
            </span>
          ),
        },
      ],
    },
  ];

  return (
    <motion.div
      layout={false}
      whileHover={{ y: -2 }}
      className={classNames(
        'rounded-lg border border-border bg-card p-4 sm:p-5 flex flex-col gap-3 sm:gap-4 transition-shadow shadow-soft hover:shadow-lift',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm">
            <Sparkles size={15} strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground tracking-tight break-words">{inv.name}</p>
            <p className="text-xs text-muted-foreground">
              {inv.owner} · {inv.type === 'bond' ? 'Állampapír' : inv.type}
            </p>
          </div>
        </div>
        {!isReader ? (
          <div className="-mr-2 -mt-2 flex shrink-0 items-center gap-1">
            {onEditDetails ? (
              <button
                type="button"
                onClick={() => onEditDetails(inv)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                aria-label={`${inv.name} részletes szerkesztése`}
              >
                <Settings2 size={13} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() =>
                requestDelete({
                  title: 'Befektetés törlése',
                  message: `Biztosan törlöd a „${inv.name}" befektetést? Ez a művelet nem vonható vissza.`,
                  onConfirm: () => deleteInvestment(inv.id),
                })
              }
              className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
              aria-label={`${inv.name} befektetés törlése`}
            >
              <Trash2 size={13} />
            </button>
          </div>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className={metricLabelClassName()}>
            {editingValue ? 'Új érték (Ft)' : 'Aktuális érték'}
          </span>
          {!editingValue && !isReader ? (
            <button
              onClick={startEditValue}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-primary hover:bg-primary/10 transition-colors sm:min-h-7"
              aria-label={`${inv.name} aktuális értékének szerkesztése`}
            >
              <Pencil size={9} /> Szerkeszt
            </button>
          ) : null}
        </div>
        {editingValue ? (
          <div className="flex items-center gap-1.5">
            <Input
              type="number"
              value={valueInput}
              onChange={(e) => setValueInput(e.target.value)}
              autoFocus
              className="h-11 text-sm sm:h-8"
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveValue();
                else if (e.key === 'Escape') setEditingValue(false);
              }}
            />
            <Button size="xs" className="min-h-11 px-3 sm:min-h-7" onClick={saveValue}>
              Mentés
            </Button>
            <Button variant="ghost" size="xs" className="min-h-11 min-w-11 sm:min-h-7 sm:min-w-7" onClick={() => setEditingValue(false)} aria-label="Érték szerkesztésének mégse">
              <X size={14} />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <p
              className={classNames(
                'text-xl sm:text-2xl font-semibold tabular-nums tracking-tight leading-none break-words',
                accruedInterest < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400',
              )}
            >
              {formatHUF(totalValue)}
            </p>
            {inv.currentValue ? (
              <StatusPill status="success" size="xs">
                MÁK valós
              </StatusPill>
            ) : (
              <StatusPill status="neutral" size="xs">
                Becsült
              </StatusPill>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-border px-3 text-xs font-medium text-foreground sm:hidden"
        onClick={() => setDetailsOpen((open) => !open)}
        aria-expanded={detailsOpen}
      >
        {detailsOpen ? 'Részletek összecsukása' : 'Részletek (tőke, kamat, hozam)'}
        <ChevronDown size={14} className={classNames('transition-transform', detailsOpen && 'rotate-180')} />
      </button>
      <ObjectDetails
        groups={detailGroups}
        columns={2}
        compact
        className={classNames('pt-3 border-t border-border', detailsOpen ? 'block' : 'hidden sm:block')}
      />

      {editingPayout ? (
        <div className="rounded-md border border-border bg-muted/30 px-3 py-2.5 space-y-2">
          <Input
            type="number"
            value={payoutAmount}
            onChange={(e) => setPayoutAmount(e.target.value)}
            placeholder="Összeg"
            className="h-11 text-xs sm:h-8"
          />
          <Input
            type="date"
            value={payoutDate}
            onChange={(e) => setPayoutDate(e.target.value)}
            className="h-11 text-xs sm:h-8"
          />
          <div className="flex gap-1.5">
            <Button size="xs" onClick={savePayout} className="min-h-11 flex-1 sm:min-h-7">
              Mentés
            </Button>
            <Button variant="ghost" size="xs" onClick={() => setEditingPayout(false)} className="min-h-11 flex-1 sm:min-h-7">
              Mégse
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-2 border-t border-border">
        <MiniSwitch
          checked={inv.countInSavings !== false}
          onChange={(checked) => void updateInvestment(inv.id, { countInSavings: checked })}
          label={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.label}
          title={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.title}
          tone="success"
          disabled={isReader}
        />
        <span className="text-xs text-muted-foreground tabular-nums">
          Vásárlás: {formatDate(inv.purchaseDate)}
          {inv.maturityDate ? ` · Lejárat: ${formatDate(inv.maturityDate)}` : ''}
        </span>
      </div>
    </motion.div>
  );
}
