'use client';

import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Lock, Pencil, Wallet, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { HELP } from '@/config/help';
import { formatNumber } from '@/utils';
import classNames from 'classnames';

type BudgetBalancePanelProps = {
  manualBalance: string;
  onManualBalanceChange: (value: string) => void;
  balanceSaving: boolean;
  balanceSaved: boolean;
  onSave: () => void;
  isReader: boolean;
  remainingLabel?: string;
};

/** Group digits HU-style for display; raw value stays a plain number string for the parent. */
function formatGrouped(raw: string): string {
  if (raw === '' || raw === '-') return raw;
  const [intPart, ...decParts] = raw.split('.');
  const num = Number(intPart);
  if (!Number.isFinite(num)) return raw;
  const grouped = formatNumber(num);
  return decParts.length > 0 ? `${grouped},${decParts.join('')}` : grouped;
}

export function BudgetBalancePanel({
  manualBalance,
  onManualBalanceChange,
  balanceSaving,
  balanceSaved,
  onSave,
  isReader,
  remainingLabel,
}: BudgetBalancePanelProps) {
  const readOnly = isReader;
  const reduceMotion = useReducedMotion();
  const [editing, setEditing] = useState(false);
  const originalRef = useRef(manualBalance);

  const startEditing = () => {
    if (readOnly || balanceSaving) return;
    originalRef.current = manualBalance;
    setEditing(true);
  };

  const cancelEditing = () => {
    // Restore the pre-edit value in the parent (live metrics) without saving.
    onManualBalanceChange(originalRef.current);
    setEditing(false);
  };

  const saveEditing = () => {
    // Same save call/value semantics as before; only the trigger is now explicit
    // (Mentés button / Enter) instead of blur, so scrolling cannot edit or save.
    onSave();
    setEditing(false);
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { y: 4 }}
      animate={reduceMotion ? undefined : { y: 0 }}
      transition={{ duration: 0.3 }}
      className={classNames(
        'rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4',
        readOnly && 'opacity-90',
      )}
    >
      <div className="flex items-center justify-between gap-2"><FieldLabel info={HELP.budget.manualBalance} className="text-[#6E6A82]">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.06em]">
          Aktuális egyenleg · MBH Bank
          {readOnly ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className="inline-flex items-center text-muted-foreground"
                  aria-label="Olvasó jogosultság – szerkesztés nem engedélyezett"
                >
                  <Lock size={11} strokeWidth={2.2} />
                </span>
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-xs text-center">
                Olvasó jogosultság: az egyenleg csak megtekinthető, módosítás nem engedélyezett.
              </TooltipContent>
            </Tooltip>
          ) : null}
        </span>
      </FieldLabel><span className="rounded-full bg-[#FDF0DC] px-[9px] py-[2px] text-xs font-bold text-[#9A5F04]">Nincs szinkron</span></div>
      {editing && !readOnly ? (
        <>
          <div className="relative mt-3">
            <Input
              type="text"
              inputMode="decimal"
              autoFocus
              value={formatGrouped(manualBalance)}
              onChange={(e) => {
                const stripped = e.target.value.replace(/[^\d.,-]/g, '').replace(/(?!^)-/g, '');
                const [intPart, ...decParts] = stripped.replace(',', '.').split('.');
                onManualBalanceChange(decParts.length > 0 ? `${intPart}.${decParts.join('')}` : intPart);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  saveEditing();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelEditing();
                }
              }}
              disabled={balanceSaving}
              className="h-12 w-full min-w-0 pr-12 text-xl font-bold tabular-nums tracking-tight bg-card/80 border-primary/20 focus-visible:ring-primary/30"
              placeholder="0"
              aria-label="Aktuális egyenleg forintban"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
              Ft
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-11 flex-1 gap-1.5 sm:flex-none"
              disabled={balanceSaving}
              onClick={saveEditing}
              aria-label="Egyenleg mentése"
            >
              <Check size={14} /> {balanceSaving ? 'Mentés…' : 'Mentés'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 flex-1 gap-1.5 sm:flex-none"
              disabled={balanceSaving}
              onClick={cancelEditing}
              aria-label="Egyenleg szerkesztésének megszakítása mentés nélkül"
            >
              <X size={14} /> Mégse
            </Button>
          </div>
        </>
      ) : (
        <div className="mt-2">
          <span className="block whitespace-nowrap text-[34px] font-extrabold leading-tight tabular-nums text-[#211D33]">
            {formatGrouped(manualBalance) || '0'}
            <span className="ml-1.5 text-lg font-bold">Ft</span>
          </span>
          {!readOnly ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3.5 gap-[7px]"
              disabled={balanceSaving}
              onClick={startEditing}
              aria-label="Aktuális egyenleg szerkesztése"
            >
              <Pencil size={16} /> Egyenleg átírása
            </Button>
          ) : null}
          <Button type="button" size="sm" disabled title="Az MBH szinkron még nincs összekapcsolva" className="ml-2 mt-3.5 gap-[7px]">
            Szinkronizálás most
          </Button>
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2 text-[13px] leading-snug text-[#6E6A82]">
        <span className="inline-flex min-w-0 items-center gap-1">
          {readOnly ? <Lock size={11} strokeWidth={2.2} className="shrink-0" /> : null}
          <span>
            {readOnly ? 'Csak megtekintés · ' : ''}Kézzel megadott egyenleg. Az MBH szinkron nincs összekapcsolva, ezért banki egyeztetés még nem készül.{remainingLabel ? ` Marad a még fizetendők után: ${remainingLabel}.` : ''}
          </span>
        </span>
        {balanceSaving ? (
          <span className="shrink-0">Mentés…</span>
        ) : balanceSaved ? (
          <span className="inline-flex shrink-0 items-center gap-1 text-emerald-600 font-medium">
            <Check size={11} strokeWidth={2.5} /> Mentve
          </span>
        ) : null}
      </div>
    </motion.div>
  );
}
