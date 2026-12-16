'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, Trash2, Pencil, X, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { IconPod, StatusPill, MiniSwitch, ObjectDetails, type DetailGroup, metricLabelClassName } from '@/components/design';
import { savingsItemIcon } from './savings-item-icon';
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
  const itemIcon = savingsItemIcon(inv.name, 'investment');
  const counted = inv.countInSavings !== false;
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
                  ? 'text-[#DE3B4B]'
                  : row.label.includes('Lejárat')
                    ? 'text-[#9A5F04]'
                    : 'text-[#177A4C]'
              }
            >
              {row.label === 'Következő kamat' && row.amount > 0 ? '+' : ''}
              {formatHUF(row.amount)}
            </span>
          ) : (
            <span className="text-[13px] text-[#5A6B84]">{row.hint}</span>
          ),
        })),
        {
          label: `Hozam (${daysPassed} nap)`,
          value: (
            <span className={accruedInterest >= 0 ? 'text-[#177A4C]' : 'text-[#DE3B4B]'}>
              {accruedInterest >= 0 ? '+' : ''}
              {formatHUF(accruedInterest)}
            </span>
          ),
        },
      ],
    },
  ];

  return (
    <article className="flex flex-col gap-4 rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:gap-2.5 max-sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <IconPod icon={itemIcon.icon} tone={itemIcon.tone} />
          <div className="min-w-0">
            <p className="break-words text-[15px] font-bold text-[#13233B]">{inv.name}</p>
            <p className="text-[13px] text-[#5A6B84]">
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
                className="flex min-h-11 min-w-11 items-center justify-center rounded-[8px] text-[#5A6B84] transition-colors hover:bg-[#E3EEF9] hover:text-[#13233B]"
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
              className="flex min-h-11 min-w-11 items-center justify-center rounded-[8px] text-[#5A6B84] transition-colors hover:bg-[#FDEBEC] hover:text-[#B42332]"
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
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[8px] px-2 text-xs font-bold text-[#125E9F] transition-colors hover:bg-[#E3EEF9] sm:min-h-7"
              aria-label={`${inv.name} aktuális értékének szerkesztése`}
            >
              <Pencil size={9} /> Szerkeszt
            </button>
          ) : null}
        </div>
        {editingValue ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
            <Button size="xs" className="min-h-11 w-full px-3 sm:min-h-7 sm:w-auto" onClick={saveValue}>
              Mentés
            </Button>
            <Button variant="ghost" size="xs" className="min-h-11 w-full sm:min-h-7 sm:w-auto sm:min-w-7" onClick={() => setEditingValue(false)} aria-label="Érték szerkesztésének mégse">
              <X size={14} />
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <p
              className={classNames(
                'whitespace-nowrap text-xl font-semibold tabular-nums tracking-tight leading-none sm:text-2xl',
                accruedInterest < 0
                  ? 'text-[#DE3B4B]'
                  : 'text-[#177A4C]',
              )}
            >
              {formatHUF(totalValue)}
            </p>
            <span className="max-sm:hidden">
              {inv.currentValue ? (
                <StatusPill status="success">MÁK valós</StatusPill>
              ) : (
                <StatusPill status="neutral">Becsült</StatusPill>
              )}
            </span>
            <span className={counted ? 'max-sm:hidden' : undefined}>
              <StatusPill status={counted ? 'success' : 'neutral'} dot>
                {counted ? 'Számít a megtakarításba' : 'Nem számít bele'}
              </StatusPill>
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        className="flex min-h-11 items-center justify-between gap-2 rounded-[8px] border border-[#D9E2EF] px-4 text-xs font-bold text-[#13233B] sm:hidden"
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
        className={classNames('border-t border-[#D9E2EF] pt-3', detailsOpen ? 'block' : 'hidden sm:block')}
      />

      {editingPayout ? (
        <div className="space-y-2 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4">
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

      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#D9E2EF] pt-3 max-sm:pt-2">
        <MiniSwitch
          checked={counted}
          onChange={(checked) => void updateInvestment(inv.id, { countInSavings: checked })}
          label={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.label}
          title={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.title}
          tone="success"
          disabled={isReader}
        />
        <span className="text-[13px] tabular-nums text-[#5A6B84] [overflow-wrap:anywhere]">
          Vásárlás: {formatDate(inv.purchaseDate)}
          {inv.maturityDate ? ` · Lejárat: ${formatDate(inv.maturityDate)}` : ''}
        </span>
      </div>
    </article>
  );
}
