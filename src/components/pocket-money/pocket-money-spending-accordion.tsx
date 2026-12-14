'use client';

import { useMemo } from 'react';
import { SubEnvelopeAccordion } from '@/components/design';
import { computeMerchantBreakdown } from '@/calculations/budget-insights';
import { toHuf } from '@/utils/money';
import type { PocketMoneyEntry } from '@/types/pocket-money';
import { useSessionOpen } from './pocket-money-disclosure';

type PocketMoneySpendingAccordionProps = {
  memberLabel: string;
  /** A kiválasztott gyerek tárgyhavi tételei (minden típus). */
  entries: PocketMoneyEntry[];
  exchangeRates: Record<string, number>;
  onAdd?: () => void;
};

/**
 * A kiválasztott gyerek havi költései alkéretként: hely/megjegyzés szerinti
 * bontás és dátum szerinti költésnapló, a havi kiosztáshoz mérve.
 * Vegyes pénznemnél minden tétel forintra váltva szerepel, ahogy az
 * egyenleg is. Csak valódi tételekből számol, új adatot nem hoz létre.
 */
export function PocketMoneySpendingAccordion({
  memberLabel,
  entries,
  exchangeRates,
  onAdd,
}: PocketMoneySpendingAccordionProps) {
  const breakdown = useMemo(
    () =>
      computeMerchantBreakdown(
        entries
          .filter((entry) => entry.entryType === 'expense')
          .map((entry) => ({
            id: entry.id,
            date: entry.entryDate,
            // A bontás a negatív összeget tekinti költésnek.
            amount: -toHuf(entry.amount, entry.currency, exchangeRates),
            reason: entry.note?.trim() || 'Megjegyzés nélkül',
          })),
        { currency: 'HUF', exchangeRates, unknownLabel: 'Megjegyzés nélkül' },
      ),
    [entries, exchangeRates],
  );

  const frameAmount = useMemo(
    () =>
      entries
        .filter((entry) => entry.entryType === 'allowance')
        .reduce((sum, entry) => sum + toHuf(entry.amount, entry.currency, exchangeRates), 0),
    [entries, exchangeRates],
  );

  const [open, , setOpen] = useSessionOpen(`spending-${memberLabel}`);
  return (
    <SubEnvelopeAccordion
      open={open}
      onOpenChange={setOpen}
      title={`${memberLabel} költései · hely szerint`}
      breakdown={breakdown}
      frameAmount={frameAmount > 0 ? Math.round(frameAmount) : undefined}
      onAdd={onAdd}
      addLabel="Tétel rögzítése"
    />
  );
}
