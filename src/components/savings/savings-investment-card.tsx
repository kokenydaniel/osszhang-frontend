'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { CalendarClock, ChevronDown, Info, Pencil, Settings2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { IconPod, ObjectDetails, StatusPill, type DetailGroup } from '@/components/design';
import { savingsItemIcon } from './savings-item-icon';
import { SavingsRowActions, type SavingsRowAction } from './savings-row-actions';
import { formatDate, formatHUF } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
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

const TYPE_LABELS: Record<string, string> = {
  bond: 'Állampapír',
  stock: 'Részvény',
  other: 'Egyéb befektetés',
};

function signedHuf(amount: number): string {
  if (amount > 0) return `+${formatHUF(amount)}`;
  if (amount < 0) return `−${formatHUF(Math.abs(amount))}`;
  return formatHUF(0);
}

/** Compact investment row; details and inline edits open under the row. */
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
  const nextPayout = savingsCalculations.estimateNextInvestmentPayout(inv);
  const typeLabel = TYPE_LABELS[inv.type] ?? inv.type;

  const startEditValue = () => {
    if (!canEditHousehold(useAuthStore.getState().user)) return;
    setValueInput(inv.currentValue ? String(inv.currentValue) : String(Math.round(totalValue)));
    setDetailsOpen(true);
    setEditingValue(true);
  };

  const saveValue = () => {
    const newVal = Number(valueInput);
    if (!Number.isFinite(newVal) || newVal < 0) return;
    void updateInvestment(inv.id, { currentValue: newVal });
    setEditingValue(false);
  };

  const startEditPayout = () => {
    if (!canEditHousehold(useAuthStore.getState().user)) return;
    setPayoutAmount(inv.nextPayoutAmount ? String(inv.nextPayoutAmount) : '');
    setPayoutDate(inv.nextPayoutDate ?? '');
    setDetailsOpen(true);
    setEditingPayout(true);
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
          label:
            row.date && row.label === 'Következő kamat'
              ? `${row.label} (${row.date.replace(/-/g, '.')})`
              : row.label,
          value:
            row.amount != null ? (
              <span
                className={
                  row.amount < 0
                    ? 'text-[#C62828]'
                    : row.label.includes('Lejárat')
                      ? 'text-[#B45309]'
                      : 'text-[#15803D]'
                }
              >
                {row.label === 'Következő kamat' && row.amount > 0 ? '+' : ''}
                {formatHUF(row.amount)}
              </span>
            ) : (
              <span className="text-[13px] text-[#64748B]">{row.hint}</span>
            ),
        })),
        {
          label: `Hozam (${daysPassed} nap)`,
          value: (
            <span className={accruedInterest >= 0 ? 'text-[#15803D]' : 'text-[#C62828]'}>
              {signedHuf(accruedInterest)}
            </span>
          ),
        },
        { label: 'Vásárlás', value: formatDate(inv.purchaseDate) },
        ...(inv.maturityDate
          ? [{ label: 'Lejárat', value: formatDate(inv.maturityDate) }]
          : []),
        {
          label: 'Érték alapja',
          value: inv.currentValue ? 'Kézzel megadott aktuális érték' : 'Becsült érték',
        },
      ],
    },
  ];

  const actions: SavingsRowAction[] = [
    {
      label: detailsOpen ? 'Részletek összecsukása' : 'Részletek',
      icon: Info,
      onSelect: () => setDetailsOpen((open) => !open),
    },
    ...(!isReader
      ? [
          { label: 'Érték szerkesztése', icon: Pencil, onSelect: startEditValue },
          {
            label: 'Következő kamat szerkesztése',
            icon: CalendarClock,
            onSelect: startEditPayout,
          },
          ...(onEditDetails
            ? [
                {
                  label: 'Részletes szerkesztés',
                  icon: Settings2,
                  onSelect: () => onEditDetails(inv),
                },
              ]
            : []),
        ]
      : []),
  ];

  return (
    <article className="border-t border-[#DCE6F2] py-1 first:border-t-0">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setDetailsOpen((open) => !open)}
          aria-expanded={detailsOpen}
          aria-label={`${inv.name} részletei`}
          title="Részletek"
          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-[10px] px-1 py-1.5 text-left transition-colors hover:bg-[#F2F5F9] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] max-sm:gap-2.5"
        >
          <IconPod icon={itemIcon.icon} tone={counted ? itemIcon.tone : 'warning'} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-extrabold leading-tight text-[#13233A]" title={inv.name}>
              {inv.name}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] leading-tight text-[#64748B]">
              <StatusPill status="primary">{typeLabel}</StatusPill>
              <span>{inv.owner}</span>
              {inv.annualInterestRate > 0 ? (
                <span>
                  kamat{' '}
                  {inv.annualInterestRate.toLocaleString('hu-HU', { maximumFractionDigits: 2 })}%
                </span>
              ) : null}
              {nextPayout ? (
                <span>
                  {nextPayout.label.toLowerCase()}{' '}
                  {nextPayout.date ? formatDate(nextPayout.date) : ''}
                  {nextPayout.amount > 0 ? ` · ${formatHUF(nextPayout.amount)}` : ''}
                </span>
              ) : inv.maturityDate ? (
                <span>lejárat {formatDate(inv.maturityDate)}</span>
              ) : null}
              <StatusPill status={inv.currentValue ? 'success' : 'neutral'}>
                {inv.currentValue ? 'Kézi érték' : 'Becsült'}
              </StatusPill>
              {!counted ? <StatusPill status="neutral">Nem számít bele</StatusPill> : null}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block whitespace-nowrap text-base font-extrabold leading-tight tabular-nums text-[#0B3D6E] max-sm:text-[15px]">
              {formatHUF(totalValue)}
            </span>
            <span className="mt-0.5 block whitespace-nowrap text-[12.5px] tabular-nums text-[#64748B] max-sm:hidden">
              tőke {formatHUF(inv.principalAmount)} ·{' '}
              <span className={accruedInterest >= 0 ? 'font-bold text-[#15803D]' : 'font-bold text-[#C62828]'}>
                {signedHuf(accruedInterest)}
              </span>
            </span>
          </span>
          <ChevronDown
            size={16}
            aria-hidden
            className={classNames(
              'shrink-0 text-[#64748B] transition-transform max-sm:hidden',
              detailsOpen && 'rotate-180',
            )}
          />
        </button>
        <SavingsRowActions
          itemLabel={`${inv.name} befektetés`}
          actions={actions}
          counted={counted}
          onCountedChange={(checked) =>
            void updateInvestment(inv.id, { countInSavings: checked })
          }
          onDelete={() =>
            requestDelete({
              title: 'Befektetés törlése',
              message: `Biztosan törlöd a „${inv.name}” befektetést (${formatHUF(totalValue)})? Ez a művelet nem vonható vissza.`,
              onConfirm: () => deleteInvestment(inv.id),
            })
          }
          isReader={isReader}
        />
      </div>

      {detailsOpen ? (
        <div className="mb-2 ml-1 rounded-[10px] border border-[#DCE6F2] bg-[#F7F9FC] p-3 sm:ml-[46px]">
          <ObjectDetails groups={detailGroups} columns={2} compact />
          {!isReader && editingValue ? (
            <div className="mt-3 flex flex-col gap-2 border-t border-[#DCE6F2] pt-3 sm:flex-row sm:items-center">
              <label className="text-[13px] font-bold text-[#13233A]" htmlFor={`investment-value-${inv.id}`}>
                Új érték (Ft)
              </label>
              <Input
                id={`investment-value-${inv.id}`}
                type="number"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                autoFocus
                className="h-11 text-sm sm:h-9"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveValue();
                  else if (e.key === 'Escape') setEditingValue(false);
                }}
              />
              <Button size="xs" className="min-h-11 px-3 sm:min-h-9" onClick={saveValue}>
                Mentés
              </Button>
              <Button
                variant="ghost"
                size="xs"
                className="min-h-11 sm:min-h-9"
                onClick={() => setEditingValue(false)}
                aria-label="Érték szerkesztésének mégse"
              >
                <X size={14} aria-hidden /> Mégse
              </Button>
            </div>
          ) : null}
          {!isReader && editingPayout ? (
            <div className="mt-3 grid gap-2 border-t border-[#DCE6F2] pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:items-end">
              <label className="text-[13px] font-bold text-[#13233A]">
                Következő kamat összege (Ft)
                <Input
                  type="number"
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  placeholder="Összeg"
                  className="mt-1 h-11 text-sm sm:h-9"
                />
              </label>
              <label className="text-[13px] font-bold text-[#13233A]">
                Következő kamat dátuma
                <Input
                  type="date"
                  value={payoutDate}
                  onChange={(e) => setPayoutDate(e.target.value)}
                  className="mt-1 h-11 text-sm sm:h-9"
                />
              </label>
              <Button size="xs" onClick={savePayout} className="min-h-11 px-3 sm:min-h-9">
                Mentés
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setEditingPayout(false)}
                className="min-h-11 sm:min-h-9"
              >
                Mégse
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
