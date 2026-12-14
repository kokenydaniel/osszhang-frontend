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
        'relative overflow-hidden rounded-xl border border-primary/25 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-4 shadow-glow sm:p-5',
        readOnly && 'opacity-90',
      )}
    >
      <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-primary via-violet-500 to-primary" />
      <FieldLabel info={HELP.budget.manualBalance} className="text-primary">
        <span className="inline-flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-wider">
          <Wallet size={11} /> Aktuális egyenleg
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
      </FieldLabel>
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
              className="h-12 pr-14 text-2xl font-bold tabular-nums bg-card/80 border-primary/20 focus-visible:ring-primary/30"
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
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-primary/20 bg-card/80 px-3 py-1.5">
          <span className="min-w-0 truncate text-2xl font-bold tabular-nums text-foreground">
            {formatGrouped(manualBalance) || '0'}
            <span className="ml-1.5 text-sm font-medium text-muted-foreground">Ft</span>
          </span>
          {!readOnly ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11 min-w-11 shrink-0 gap-1.5"
              disabled={balanceSaving}
              onClick={startEditing}
              aria-label="Aktuális egyenleg szerkesztése"
            >
              <Pencil size={14} /> Szerkesztés
            </Button>
          ) : null}
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          {readOnly ? (
            <>
              <Lock size={11} strokeWidth={2.2} />
              Csak megtekintés
            </>
          ) : (
            <>
              <Pencil size={11} strokeWidth={2.2} />
              Bankszámla / készpénz
            </>
          )}
        </span>
        {balanceSaving ? (
          <span>Mentés…</span>
        ) : balanceSaved ? (
          <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
            <Check size={11} strokeWidth={2.5} /> Mentve
          </span>
        ) : null}
      </div>
      <p className="mt-2 border-t border-primary/15 pt-2 text-[0.65rem] leading-relaxed text-muted-foreground">
        Kézzel megadott egyenleg
        <span className="block">MBH szinkron nincs összekapcsolva</span>
      </p>
    </motion.div>
  );
}
