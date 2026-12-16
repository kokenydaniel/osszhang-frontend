'use client';

import { useState } from 'react';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  History,
  PiggyBank,
  Scale,
} from 'lucide-react';
import { formatCompactThousands, formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { ProgressBar, SectionPanel } from '@/components/design';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import {
  BUDGET_YEAR_CHART_COLORS,
  type BudgetYearLedgerGroup,
  type BudgetYearSnapshot,
} from '@/calculations/budget-year';

type BudgetYearExtraPanelsProps = {
  selectedYear: number;
  snapshot: BudgetYearSnapshot;
  showDebts: boolean;
  showSavings: boolean;
};

function MiniMonthChart({
  data,
  dataKey,
  color,
  formatter,
  seriesName,
}: {
  data: { name: string; [key: string]: string | number }[];
  dataKey: string;
  color: string;
  formatter?: (value: number) => string;
  seriesName?: string;
}) {
  if (data.every((row) => Number(row[dataKey] ?? 0) === 0)) {
    return (
      <p className="text-xs text-muted-foreground py-6 text-center">Nincs adat ebben az évben.</p>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={160}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(0.92 0.004 250)" />
        <XAxis dataKey="name" interval={0} tick={{ fontSize: 9, fill: 'oklch(0.50 0.012 245)' }} axisLine={false} tickLine={false} />
        <YAxis
          tick={{ fontSize: 10, fill: 'oklch(0.50 0.012 245)' }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => formatCompactThousands(Number(v))}
          width={46}
        />
        <Tooltip
          formatter={(value) => [
            formatter ? formatter(Number(value)) : formatHUF(Number(value)),
            seriesName ?? '',
          ]}
          contentStyle={{ fontSize: 11 }}
        />
        <Bar dataKey={dataKey} name={seriesName} fill={color} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// Share-of-total bar: length is the share of all withdrawals, colour steps
// green -> blue -> orange -> red as the share grows.
function shareBarClass(share: number): string {
  if (share >= 0.5) return 'bg-rose-500';
  if (share >= 0.25) return 'bg-amber-500';
  if (share >= 0.1) return 'bg-sky-500';
  return 'bg-emerald-500';
}

function formatSignedHUF(value: number): string {
  if (value > 0) return `+${formatHUF(value)}`;
  if (value < 0) return `−${formatHUF(Math.abs(value))}`;
  return formatHUF(0);
}

type SavingsTooltipEntry = {
  payload?: { deposits?: number; withdrawals?: number; net?: number };
};

function SavingsMonthTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string;
  payload?: SavingsTooltipEntry[];
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="text-emerald-700">Elrakva: +{formatHUF(point.deposits ?? 0)}</p>
      <p className="text-rose-600">Kivéve: −{formatHUF(point.withdrawals ?? 0)}</p>
      <p className="font-semibold text-foreground">
        Nettó félretett: {formatSignedHUF(point.net ?? 0)}
      </p>
    </div>
  );
}

function SavingsMonthChart({
  data,
}: {
  data: { name: string; deposits: number; withdrawals: number; net: number }[];
}) {
  if (data.every((row) => row.deposits === 0 && row.withdrawals === 0)) {
    return (
      <p className="text-xs text-muted-foreground py-6 text-center">
        Ebben az évben nem volt elrakás vagy kivét a beszámító számlákon.
      </p>
    );
  }

  return (
    <div>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(0.92 0.004 250)" />
          <XAxis dataKey="name" interval={0} tick={{ fontSize: 9, fill: 'oklch(0.50 0.012 245)' }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fontSize: 10, fill: 'oklch(0.50 0.012 245)' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => formatCompactThousands(Number(v))}
            width={46}
          />
          <Tooltip content={<SavingsMonthTooltip />} />
          <ReferenceLine y={0} stroke="oklch(0.70 0.01 245)" />
          <Bar dataKey="net" name="Nettó félretett" radius={[3, 3, 0, 0]}>
            {data.map((row) => (
              <Cell
                key={row.name}
                fill={row.net < 0 ? '#C62828' : BUDGET_YEAR_CHART_COLORS.savings}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="text-[0.65rem] text-muted-foreground">
        Zöld oszlop: többet raktatok el, mint amennyit kivettetek. Piros, nullánál lejjebb
        nyúló oszlop: abban a hónapban többet vettetek ki.
      </p>
    </div>
  );
}

export function BudgetYearIncomePanel({ snapshot, selectedYear }: Pick<BudgetYearExtraPanelsProps, 'snapshot' | 'selectedYear'>) {
  if (snapshot.incomeCategoryRows.length === 0) return null;

  const max = Math.max(...snapshot.incomeCategoryRows.map((row) => row.value));

  return (
    <SectionPanel
      title="Bevétel források"
      description={`${selectedYear} · befolyt bevételek kategóriánként`}
      icon={ArrowUpRight}
      tone="success"
      info={HELP.budget.yearIncomeSources}
      className="shadow-soft"
    >
      <div className="flex flex-col gap-3.5">
        {snapshot.incomeCategoryRows.map((row, index) => {
          const color = BUDGET_YEAR_CHART_COLORS.bars[index % BUDGET_YEAR_CHART_COLORS.bars.length];
          return (
            <div key={row.name} className="flex flex-col gap-1.5">
              <div className="flex justify-between items-start gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground min-w-0">
                  <span className="h-2 w-2 rounded-sm shrink-0" style={{ background: color }} />
                  <span className="min-w-0 break-words">{row.name}</span>
                </span>
                <span className="font-semibold text-emerald-700 tabular-nums shrink-0">
                  {row.sharePercent}% · {formatHUF(row.value)}
                </span>
              </div>
              <ProgressBar value={row.value} max={max} size="md" barStyle={{ backgroundColor: color }} />
            </div>
          );
        })}
      </div>
    </SectionPanel>
  );
}

export function BudgetYearMissedIncomePanel({
  snapshot,
  selectedYear,
}: Pick<BudgetYearExtraPanelsProps, 'snapshot' | 'selectedYear'>) {
  const [open, setOpen] = useState(false);
  const missed = snapshot.missedIncome;
  if (!missed) return null;
  const months = [...missed.byMonth].sort((a, b) => b.month - a.month);

  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-[#F3D3A7] bg-[#FFF3E0] px-3.5 py-2 text-sm text-[#7C4A03]">
        <span className="inline-flex min-w-0 items-center gap-2">
          <AlertTriangle size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0">
            <b>Elmaradt bevétel ({selectedYear}):</b> {months.length} hónap · összesen{' '}
            <b className="whitespace-nowrap tabular-nums">{formatHUF(missed.totalMissed)}</b>{' '}
            várt bevétel nem folyt be
          </span>
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="ml-auto inline-flex min-h-11 shrink-0 items-center rounded-[8px] border border-[#E8C48F] bg-white px-3 text-[13px] font-bold text-[#7C4A03] hover:bg-[#FFF8EC]"
        >
          Részletek
        </button>
      </div>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={`Elmaradt bevétel (${selectedYear})`} description={missed.headlineDescription} size="sm">
        <div className="flex min-w-0 flex-col gap-3">
          <ul className="flex min-w-0 flex-col divide-y divide-[#D9E2EF]">
            {months.map((month) => (
              <li key={month.month} className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0"><b className="text-[#13233B]">{month.monthLabel}</b> <span className="text-[#5A6B84]">· {month.count} tétel</span></span>
                <b className="shrink-0 whitespace-nowrap tabular-nums text-[#B42332]">{formatHUF(month.amount)}</b>
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 items-center justify-between gap-3 border-t border-[#D9E2EF] pt-3 text-sm">
            <span className="text-[#5A6B84]">Összesen</span>
            <b className="shrink-0 whitespace-nowrap tabular-nums text-[#B42332]">{formatHUF(missed.totalMissed)}</b>
          </div>
          <p className="text-[13px] leading-snug text-[#5A6B84]">{HELP.budget.yearMissedIncome}</p>
          <div className="flex justify-end"><Button type="button" className="min-h-11" onClick={() => setOpen(false)}>Bezárás</Button></div>
        </div>
      </Modal>
    </>
  );
}

export function BudgetYearDebtsSavingsPanel({
  snapshot,
  selectedYear,
  showDebts,
  showSavings,
}: BudgetYearExtraPanelsProps) {
  const [savingsOpen, setSavingsOpen] = useState(false);
  const debts = showDebts ? snapshot.debts : null;
  const savings = showSavings ? snapshot.savings : null;
  if (!debts && !savings) return null;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {debts ? (
        <SectionPanel
          title="Tartozás törlesztése"
          description={`${selectedYear} · havonta ténylegesen kifizetett részletek`}
          icon={Scale}
          tone="success"
          info={HELP.budget.yearDebts}
          className="shadow-soft"
          noPadding
        >
          <div className="flex min-w-0 flex-col gap-4 p-4">
            <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3 text-xs">
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-muted-foreground">Kifizetve {selectedYear}-ban</p>
                <p className="text-base font-semibold whitespace-nowrap tabular-nums text-foreground">{formatHUF(debts.totalPaidInYear)}</p>
                <p className="text-[0.65rem] text-muted-foreground mt-0.5">rögzített részletfizetések alapján</p>
              </div>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-muted-foreground">Hátralévő tartozás most</p>
                <p className="text-base font-semibold whitespace-nowrap tabular-nums text-foreground">
                  {formatHUF(debts.totalRemainingNow)}
                </p>
              </div>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-muted-foreground">Aktív tartozás</p>
                <p className="text-base font-semibold whitespace-nowrap tabular-nums text-foreground">{debts.activeDebtsCount} db</p>
              </div>
            </div>
            <p className="text-[0.65rem] text-muted-foreground">Zöld oszlop: a tartozás fogyása jó hír, ezért nem piros.</p>
            <MiniMonthChart
              data={debts.monthlyChart}
              dataKey="paid"
              color={BUDGET_YEAR_CHART_COLORS.debt}
              seriesName="Kifizetett részlet"
            />
          </div>
        </SectionPanel>
      ) : null}

      {savings ? (
        <SectionPanel
          title="Megtakarítások mozgása"
          description={`${selectedYear} · havonta mennyit raktatok el és vettetek ki`}
          icon={PiggyBank}
          tone="success"
          info={HELP.budget.yearSavings}
          className="shadow-soft"
          noPadding
        >
          <div className="flex min-w-0 flex-col gap-4 p-4">
            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-muted-foreground">Elrakva az évben</p>
                <p className="text-base font-semibold whitespace-nowrap tabular-nums text-emerald-700">
                  +{formatHUF(savings.totalDepositsInYear)}
                </p>
              </div>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <p className="text-muted-foreground">Kivéve az évben</p>
                <p className="text-base font-semibold whitespace-nowrap tabular-nums text-rose-600">
                  −{formatHUF(savings.totalWithdrawalsInYear)}
                </p>
              </div>
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2 min-[420px]:col-span-2 sm:col-span-1">
                <p className="text-muted-foreground">Nettó félretett</p>
                <p
                  className={`text-base font-semibold whitespace-nowrap tabular-nums ${
                    savings.netInYear < 0 ? 'text-rose-600' : 'text-foreground'
                  }`}
                >
                  {formatSignedHUF(savings.netInYear)}
                </p>
                <p className="text-[0.65rem] text-muted-foreground mt-0.5">
                  elrakva − kivéve · {savings.accountCount} beszámító számla
                </p>
              </div>
            </div>
            <SavingsMonthChart data={savings.monthlyChart} />
            <div className="rounded-[12px] border border-border bg-muted/20">
              <button type="button" aria-expanded={savingsOpen} onClick={() => setSavingsOpen((v) => !v)} className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm font-bold text-[#0B3D6E]">
                <span className="min-w-0">Havi részletek és kivételi okok <span className="font-medium text-muted-foreground">· minden hónap, minden okkal</span></span>
                <ChevronDown size={16} aria-hidden className={savingsOpen ? 'shrink-0 rotate-180 transition-transform' : 'shrink-0 transition-transform'} />
              </button>
              {savingsOpen ? (
                <div className="flex min-w-0 flex-col gap-4 border-t border-border bg-white px-3.5 py-3">
            <div className="flex flex-col divide-y divide-border">
              {[...savings.monthlyChart]
                .reverse()
                .filter((point) => point.deposits > 0 || point.withdrawals > 0)
                .map((point) => (
                  <div key={point.name} className="py-2.5 flex flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground capitalize">
                        {point.monthLabel}
                      </p>
                      <p
                        className={`shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums ${
                          point.net < 0 ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatSignedHUF(point.net)}
                      </p>
                    </div>
                    <p className="text-[0.7rem] tabular-nums text-muted-foreground">
                      Elrakva +{formatHUF(point.deposits)} · Kivéve −{formatHUF(point.withdrawals)}
                    </p>
                    {point.withdrawalReasons.map((row) => (
                      <p
                        key={row.reason}
                        className="text-[0.7rem] tabular-nums text-muted-foreground pl-3 flex justify-between gap-2"
                      >
                        <span className="min-w-0 break-words" title={row.reason}>
                          {row.reason}
                          {row.count > 1 ? ` (${row.count}×)` : ''}
                        </span>
                        <span className="shrink-0 whitespace-nowrap">−{formatHUF(row.total)}</span>
                      </p>
                    ))}
                  </div>
                ))}
            </div>
            {savings.withdrawalReasons.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-foreground">Mire vettük ki?</p>
                {savings.withdrawalReasons.map((row) => {
                  const share =
                    savings.totalWithdrawalsInYear > 0
                      ? row.total / savings.totalWithdrawalsInYear
                      : 0;
                  return (
                    <div key={row.reason} className="flex flex-col gap-1">
                      <div className="flex justify-between gap-2 text-xs">
                        <span className="min-w-0 break-words font-medium text-foreground" title={row.reason}>
                          {row.reason}
                        </span>
                        <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">
                          {row.count > 1 ? `${row.count}× · ` : ''}−{formatHUF(row.total)} ·{' '}
                          {Math.round(share * 100)}%
                        </span>
                      </div>
                      <ProgressBar
                        value={share * 100}
                        max={100}
                        size="sm"
                        barClassName={shareBarClass(share)}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}
            <p className="text-[0.65rem] text-muted-foreground">
              Csak azok a számlák számítanak bele, amelyeken be van kapcsolva a „Számít a
              megtakarításba” kapcsoló. A vállalkozás számláján kapcsold ki ezt a
              kapcsolót a megtakarítási kártyán, így a pénze nem kerül bele ebbe a kimutatásba.
            </p>
                </div>
              ) : null}
            </div>
          </div>
        </SectionPanel>
      ) : null}
    </div>
  );
}

function LedgerGroupCard({ group }: { group: BudgetYearLedgerGroup }) {
  return (
    <div className="rounded-lg border border-border bg-card/50 overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-foreground">{group.parentDescription}</p>
          <p className="text-[0.65rem] text-muted-foreground">{group.parentCategory}</p>
        </div>
        <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
          {formatHUF(group.totalSpent)}
        </p>
      </div>
      {group.merchants.length === 0 ? (
        <p className="text-xs text-muted-foreground px-4 py-3">Nincs rögzített költés ebben az évben.</p>
      ) : (
        <div className="px-4 py-3 flex flex-col gap-2.5">
          {group.merchants.map((merchant) => {
            const share = group.totalSpent > 0 ? merchant.amount / group.totalSpent : 0;
            return (
              <div key={merchant.label} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2 text-xs">
                  <span className="min-w-0 break-words font-medium text-foreground" title={merchant.label}>
                    {merchant.label}
                  </span>
                  <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">
                    {merchant.entryCount}× · {formatHUF(merchant.amount)} ·{' '}
                    {Math.round(share * 100)}%
                  </span>
                </div>
                <ProgressBar
                  value={share * 100}
                  max={100}
                  size="sm"
                  barClassName={shareBarClass(share)}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function BudgetYearLedgerPanel({
  snapshot,
  selectedYear,
}: Pick<BudgetYearExtraPanelsProps, 'snapshot' | 'selectedYear'>) {
  const [open, setOpen] = useState(false);
  if (snapshot.ledgerGroups.length === 0) return null;

  return (
    <SectionPanel
      title="Költésnapló bontás"
      description={`${selectedYear} · kereten belüli költések (pl. Lidl, Kifli.hu)`}
      icon={History}
      tone="info"
      info={HELP.budget.yearLedger}
      className="shadow-soft"
    >
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-[12px] border border-border bg-muted/20 px-3.5 py-2.5 text-left text-sm font-bold text-[#0B3D6E]">
        <span className="min-w-0">Bontás megnyitása <span className="font-medium text-muted-foreground">· {snapshot.ledgerGroups.length} keret, hely/bolt szerint</span></span>
        <ChevronDown size={16} aria-hidden className={open ? 'shrink-0 rotate-180 transition-transform' : 'shrink-0 transition-transform'} />
      </button>
      {open ? (
        <div className="mt-4 flex flex-col gap-4">
          {snapshot.ledgerGroups.map((group) => (
            <LedgerGroupCard key={group.key} group={group} />
          ))}
        </div>
      ) : null}
    </SectionPanel>
  );
}

export function BudgetYearExtraPanels(props: BudgetYearExtraPanelsProps) {
  const hasIncome = props.snapshot.incomeCategoryRows.length > 0;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {hasIncome ? (
        <BudgetYearIncomePanel snapshot={props.snapshot} selectedYear={props.selectedYear} />
      ) : null}

      <BudgetYearMissedIncomePanel snapshot={props.snapshot} selectedYear={props.selectedYear} />

      <BudgetYearDebtsSavingsPanel {...props} />

      <BudgetYearLedgerPanel snapshot={props.snapshot} selectedYear={props.selectedYear} />
    </div>
  );
}
