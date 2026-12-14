'use client';

import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { AlertTriangle, Calculator } from 'lucide-react';
import {
  EmptyState,
  InsightBanner,
  InsightPanel,
  StatusBadge,
} from '@/components/design';
import { Input } from '@/components/ui/input';
import {
  computeTotalDebtCost,
  debtStatusBadge,
  simulateExtraPayment,
  type DebtCost,
} from '@/calculations/debt-cost';
import { debtsCalculations } from '@/calculations/debts';
import { resolveInstallmentPayments } from '@/helpers/debt-installment-payments';
import { formatDate, formatHUF } from '@/utils';
import { today } from '@/utils/dates';
import type { Debt } from '@/types';

function statusNote(cost: DebtCost): string {
  switch (cost.status) {
    case 'paid-off':
      return 'Kifizetve, nincs további kamat.';
    case 'missing-rate':
      return 'Nincs rögzített kamat — add meg a tartozás szerkesztésében, és számolunk.';
    case 'missing-payment':
      return 'Nincs rögzített havi részlet — add meg a tartozás szerkesztésében, és számolunk.';
    case 'underwater':
      return `A havi részlet nem fedi a kamatot: legalább ${formatHUF(cost.minimumViablePayment ?? 0)}/hó kell ahhoz, hogy fogyjon.`;
    default:
      return `${debtsCalculations.formatTerm(cost.months)} · vége ${cost.payoffDate ? formatDate(cost.payoffDate) : '—'} a jelenlegi részlettel.`;
  }
}

/**
 * Valódi költség: remaining interest per debt and in total, from the
 * recorded rate and monthly payment (month-by-month amortisation),
 * plus an extra-payment simulator. Missing rate/payment is shown as
 * missing data, never estimated.
 */
export function DebtTrueCostPanel({ debts }: { debts: Debt[] }) {
  const todayIso = today();
  const activeDebts = useMemo(
    () => debts.filter((d) => Number(d.targetAmount) - Number(d.paidAmount) > 0),
    [debts],
  );
  const total = useMemo(
    () => computeTotalDebtCost(activeDebts, todayIso),
    [activeDebts, todayIso],
  );

  const simulatable = activeDebts.filter(
    (d) => d.annualInterestRate !== null && d.annualInterestRate !== undefined &&
      d.minimumPayment !== null && d.minimumPayment !== undefined && d.minimumPayment > 0,
  );
  const [selectedDebtId, setSelectedDebtId] = useState<number | null>(null);
  const selectedDebt =
    simulatable.find((d) => d.id === selectedDebtId) ??
    [...simulatable].sort(
      (a, b) => Number(b.annualInterestRate) - Number(a.annualInterestRate),
    )[0] ??
    null;

  const form = useForm<{ extraMonthly: string }>({ defaultValues: { extraMonthly: '' } });
  const extraRaw = useWatch({ control: form.control, name: 'extraMonthly' });
  const extraMonthly = Number(String(extraRaw).replace(/\s/g, '').replace(',', '.'));
  const simulation =
    selectedDebt && Number.isFinite(extraMonthly) && extraMonthly > 0
      ? simulateExtraPayment(selectedDebt, extraMonthly, todayIso)
      : null;

  return (
    <InsightPanel
      title="Valódi költség"
      description="Mennyi kamatot fizetsz még összesen, ha a jelenlegi részleteket fizeted."
      icon={Calculator}
      badge={
        activeDebts.length > 0 ? (
          <span className="text-xs font-semibold tabular-nums text-foreground">
            Még fizetendő kamat: {formatHUF(total.totalRemainingInterest)}
          </span>
        ) : undefined
      }
      footer="Számítás: havonta a fennálló tőke éves kamat/12 része a kamat, a részlet maradéka csökkenti a tőkét; az utolsó részlet kisebb. Feltételezi, hogy a kamat és a részlet nem változik, és nincs előtörlesztési díj."
    >
      {activeDebts.length === 0 ? (
        <EmptyState
          icon={Calculator}
          title="Nincs aktív tartozás"
          description="Ha rögzítesz tartozást kamattal és havi részlettel, itt látod a valódi költségét."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col divide-y divide-border">
            {total.costs.map((cost) => {
              const debt = activeDebts.find((d) => d.id === cost.debtId);
              const badge = debt
                ? debtStatusBadge(
                    debt,
                    todayIso,
                    resolveInstallmentPayments(debt).map((p) => p.period),
                  )
                : null;
              return (
                <li key={cost.debtId} className="flex flex-col gap-1 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="inline-flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                      {cost.name}
                      {badge ? <StatusBadge kind={badge.kind} label={badge.label} /> : null}
                    </span>
                    {cost.remainingInterest !== null ? (
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {formatHUF(cost.remaining)} tőke +{' '}
                        {formatHUF(cost.remainingInterest)} kamat ={' '}
                        {formatHUF(cost.totalRemainingCost ?? 0)}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-amber-700">
                        Nem számolható a rögzített adatokból
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {cost.annualRatePercent !== null
                      ? `${String(cost.annualRatePercent).replace('.', ',')}%/év`
                      : 'kamat nincs rögzítve'}
                    {' · '}
                    {cost.monthlyPayment !== null
                      ? `${formatHUF(cost.monthlyPayment)}/hó`
                      : 'részlet nincs rögzítve'}
                    {' · '}
                    {statusNote(cost)}
                  </p>
                </li>
              );
            })}
          </ul>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-border bg-muted/20 px-2 py-3">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                Fennálló tőke
              </p>
              <p className="mt-1 text-sm font-bold tabular-nums text-foreground sm:text-base">
                {formatHUF(total.totalRemaining)}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/20 px-2 py-3">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                Még fizetendő kamat
              </p>
              <p className="mt-1 text-sm font-bold tabular-nums text-foreground sm:text-base">
                {formatHUF(total.totalRemainingInterest)}
              </p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary/[0.04] px-2 py-3">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                Összesen visszafizetendő
              </p>
              <p className="mt-1 text-sm font-bold tabular-nums text-primary sm:text-base">
                {formatHUF(total.totalRemainingCost)}
              </p>
            </div>
          </div>

          {total.excluded.length > 0 || total.underwater.length > 0 ? (
            <InsightBanner tone="warning" icon={AlertTriangle} title="Nem teljes a kép">
              {total.excluded.length > 0
                ? `${total.excluded.map((c) => c.name).join(', ')}: hiányzó kamat vagy részlet miatt kimaradt a kamatösszegből. `
                : ''}
              {total.underwater.length > 0
                ? `${total.underwater.map((c) => c.name).join(', ')}: a részlet nem fedi a kamatot, ezért nincs vége.`
                : ''}
            </InsightBanner>
          ) : null}

          {selectedDebt ? (
            <div className="rounded-lg border border-border bg-muted/20 px-3 py-3">
              <p className="text-xs font-semibold text-foreground">
                Extra befizetés szimulátor
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Tartozás
                  <select
                    className="min-h-11 rounded-md border border-border bg-card px-2 text-xs text-foreground sm:min-h-9"
                    value={selectedDebt.id}
                    onChange={(e) => setSelectedDebtId(Number(e.target.value))}
                    aria-label="Tartozás az extra befizetéshez"
                  >
                    {simulatable.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Extra havonta (Ft)
                  <Input
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="pl. 50000"
                    className="h-11 w-36 tabular-nums sm:h-9"
                    aria-label="Extra havi befizetés forintban"
                    {...form.register('extraMonthly')}
                  />
                </label>
              </div>
              {simulation ? (
                <p className="mt-2 text-sm text-foreground">
                  {simulation.baseUnderwater
                    ? `Így már fogy a tartozás: ${debtsCalculations.formatTerm(simulation.newMonths)} alatt vége (${formatDate(simulation.newPayoffDate)}). A jelenlegi részlettel sosem érne véget, ezért megtakarítást nem számolunk.`
                    : `${formatHUF(simulation.extraMonthly)}/hó extrával ${simulation.monthsSaved} hónappal korábban vége (${formatDate(simulation.newPayoffDate)}), és ${formatHUF(simulation.interestSaved ?? 0)} kamatot spórolsz.`}
                </p>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  Írj be egy extra havi összeget, és megmutatjuk, hány hónapot és mennyi
                  kamatot spórolsz a „{selectedDebt.name}” tartozáson.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Extra befizetést akkor tudunk szimulálni, ha legalább egy tartozásnál
              rögzítve van a kamat és a havi részlet.
            </p>
          )}
        </div>
      )}
    </InsightPanel>
  );
}
