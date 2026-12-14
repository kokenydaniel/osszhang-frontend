'use client';

import Link from 'next/link';
import classNames from 'classnames';
import {
  CalendarRange,
  CheckCircle2,
  HandCoins,
  Landmark,
  ListOrdered,
  PiggyBank,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  EmptyState,
  HeroCard,
  InsightPanel,
  MetricStrip,
  ProgressBar,
  SegmentedBar,
  Sparkline,
  StatusBadge,
  StatusPill,
  type MetricItem,
} from '@/components/design';
import { formatDate, formatHUF } from '@/utils';
import type { LiquidityCalendar as LiquidityCalendarData } from '@/calculations/budget-insights';
import {
  EXPENSIVE_DEBT_RATE_PERCENT,
  type DashboardNetWorth,
  type GoalStep,
} from '@/calculations/net-worth';

function signedHUF(amount: number): string {
  if (amount === 0) return formatHUF(0);
  return `${amount > 0 ? '+' : '−'}${formatHUF(Math.abs(amount))}`;
}

function percentHu(value: number): string {
  return `${String(value).replace('.', ',')}%`;
}

function monthsHu(value: number): string {
  return `${String(value).replace('.', ',')} hónap`;
}

function reserveSourceText(data: DashboardNetWorth): string {
  if (data.reserve.source === 'named') {
    return `A vésztartaléknak nevezett tétel alapján: ${data.reserve.accountNames.join(', ')}.`;
  }
  if (data.reserve.source === 'liquid-accounts') {
    return `Külön vésztartalék nincs rögzítve, ezért a célhoz nem kötött számlák egyenlege számít: ${data.reserve.accountNames.join(', ')}.`;
  }
  return 'Nincs számla, amiből tartalék számolható lenne.';
}

/** Design KPI strip: net worth / reserve / savings rate / low point. */
export function DashboardNetWorthKpis({
  data,
  liquidity,
  monthLabel,
}: {
  data: DashboardNetWorth;
  liquidity: LiquidityCalendarData | null;
  monthLabel: string;
}) {
  const { breakdown, emergency, savingsRate, currentMonthMovement } = data;
  const items: MetricItem[] = [
    {
      label: 'Nettó vagyon',
      value: formatHUF(breakdown.netWorth),
      hint: currentMonthMovement.hasMovements
        ? `ingatlan nélkül · mozgás ${monthLabel}: ${signedHUF(currentMonthMovement.total)}`
        : 'ingatlan nélkül',
      tone: breakdown.netWorth < 0 ? 'danger' : 'primary',
      emphasis: true,
    },
    {
      label: 'Vésztartalék',
      value: emergency.monthsCovered === null ? '—' : monthsHu(emergency.monthsCovered),
      hint:
        emergency.monthsCovered === null
          ? 'fix kiadás nélkül nem számolható'
          : `${formatHUF(emergency.reserve)} · cél ${emergency.targetMonths} hónap`,
      tone:
        emergency.monthsCovered === null
          ? 'default'
          : emergency.missingAmount === 0
            ? 'success'
            : emergency.monthsCovered >= 3
              ? 'warning'
              : 'danger',
    },
    {
      label: 'Megtakarítási arány',
      value: savingsRate.percent === null ? '—' : percentHu(savingsRate.percent),
      hint:
        savingsRate.percent === null
          ? `${monthLabel}: nincs befolyt bevétel`
          : `${signedHUF(savingsRate.netPutAside)} a ${formatHUF(savingsRate.incomeReceived)} bevételből`,
      tone:
        savingsRate.percent === null
          ? 'default'
          : savingsRate.percent >= 10
            ? 'success'
            : savingsRate.percent >= 0
              ? 'warning'
              : 'danger',
    },
    {
      label: 'Következő mélypont',
      value: liquidity ? formatDate(liquidity.lowestPoint.date) : '—',
      hint: liquidity
        ? `${formatHUF(liquidity.lowestPoint.balance)} vetített egyenleg`
        : 'a Költségvetés modul adataiból számolódik',
      tone: liquidity?.goesNegative ? 'danger' : 'info',
    },
  ];
  return (
    <MetricStrip items={items} columns={4} variant="separated" gridClassName="grid-cols-2 lg:grid-cols-4" />
  );
}

/**
 * Net-worth hero: the figure, its exact composition, and the recorded
 * movement of the selected month. There is no reconstructed history —
 * opening balances have no date — so the sparkline shows monthly net
 * movement, labelled as such.
 */
export function DashboardNetWorthHero({
  data,
  monthLabel,
  excludedModules,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
  excludedModules: string[];
}) {
  const { breakdown, emergency, savingsRate, currentMonthMovement, movements } = data;
  const movementValues = movements.map((m) => m.total);
  const hasMovementHistory = movements.some((m) => m.hasMovements);

  const notes: string[] = [
    'Számlák és célok + befektetések + kintlévőség − tartozások. A költségvetés kézi egyenlege nem adódik hozzá, mert ugyanaz a pénz a számlákon is szerepelhet.',
  ];
  if (breakdown.excludedCount > 0) {
    notes.push(
      `A megtakarításba nem számító ${breakdown.excludedCount} tétel (${formatHUF(breakdown.excludedTotal)}) kimarad — így a vállalkozás pénze is, hacsak nincs beszámítva.`,
    );
  }
  if (breakdown.missingFxCurrencies.length > 0) {
    notes.push(
      `Árfolyam hiányában kimaradt: ${breakdown.missingFxCurrencies.join(', ')}.`,
    );
  }
  if (excludedModules.length > 0) {
    notes.push(`Nem számolva (modul nincs bekapcsolva): ${excludedModules.join(', ')}.`);
  }

  return (
    <HeroCard
      label="Nettó vagyon"
      value={formatHUF(breakdown.netWorth)}
      negative={breakdown.netWorth < 0}
      icon={Landmark}
      hint="Ingatlan nélkül, a rögzített számlák, befektetések, kintlévőségek és tartozások alapján"
      stats={[
        {
          label: 'Vésztartalék',
          value:
            emergency.monthsCovered === null ? '—' : monthsHu(emergency.monthsCovered),
          hint:
            emergency.monthsCovered === null
              ? 'fix kiadás nélkül nem számolható'
              : `${formatHUF(emergency.reserve)} · cél ${emergency.targetMonths} hónap`,
          tone:
            emergency.monthsCovered === null
              ? 'default'
              : emergency.missingAmount === 0
                ? 'success'
                : emergency.monthsCovered >= 3
                  ? 'warning'
                  : 'danger',
        },
        {
          label: 'Megtakarítási arány',
          value: savingsRate.percent === null ? '—' : percentHu(savingsRate.percent),
          hint:
            savingsRate.percent === null
              ? `${monthLabel}: nincs befolyt bevétel`
              : `${signedHUF(savingsRate.netPutAside)} a ${formatHUF(savingsRate.incomeReceived)} bevételből`,
          tone:
            savingsRate.percent === null
              ? 'default'
              : savingsRate.percent >= 10
                ? 'success'
                : savingsRate.percent >= 0
                  ? 'warning'
                  : 'danger',
        },
        {
          label: `Mozgás · ${monthLabel}`,
          value: currentMonthMovement.hasMovements
            ? signedHUF(currentMonthMovement.total)
            : '—',
          hint: currentMonthMovement.hasMovements
            ? 'rögzített mozgások alapján'
            : 'nincs rögzített mozgás',
          tone:
            !currentMonthMovement.hasMovements || currentMonthMovement.total === 0
              ? 'default'
              : currentMonthMovement.total > 0
                ? 'success'
                : 'danger',
        },
      ]}
    >
      <div className="mt-4 grid grid-cols-1 gap-4 rounded-[10px] bg-white p-[22px] text-[#211D33] max-sm:p-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {breakdown.assetsTotal > 0 || breakdown.debtsTotal > 0 ? (
            <SegmentedBar
              ariaLabel="A nettó vagyon összetétele"
              segments={[
                {
                  label: 'Számlák és célok',
                  value: breakdown.accountsTotal,
                  valueLabel: formatHUF(breakdown.accountsTotal),
                },
                {
                  label: 'Befektetések',
                  value: breakdown.investmentsTotal,
                  valueLabel: formatHUF(breakdown.investmentsTotal),
                },
                {
                  label: 'Kintlévőség',
                  value: breakdown.receivablesTotal,
                  valueLabel: formatHUF(breakdown.receivablesTotal),
                },
                {
                  label: 'Tartozások',
                  value: breakdown.debtsTotal,
                  valueLabel: `−${formatHUF(breakdown.debtsTotal)}`,
                  colorClassName: 'bg-[#DE3B4B]',
                },
              ]}
            />
          ) : (
            <p className="text-[13px] text-[#6E6A82]">
              Minden összetevő nulla — amint rögzítesz számlát, befektetést, kintlévőséget
              vagy tartozást, itt jelenik meg a bontás.
            </p>
          )}
        </div>
        <div className="lg:col-span-2">
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
            Havi nettó mozgás · utolsó {movements.length} hónap
          </p>
          {hasMovementHistory ? (
            <>
              <Sparkline
                values={movementValues}
                width={220}
                height={44}
                className="mt-2 max-w-full"
                stroke="#6D5DF6"
                fill="#EFEDFD"
                positive={currentMonthMovement.total >= 0}
              />
              <p className="mt-1.5 text-[13px] text-[#6E6A82]">
                {monthLabel}: elrakva/kivéve {signedHUF(currentMonthMovement.savingsMovement)},
                kintlévőség {signedHUF(currentMonthMovement.receivablesMovement)},
                tartozásból visszafizetve {formatHUF(currentMonthMovement.debtRepaid)}.
                Befektetés-értékváltozás és árfolyammozgás nincs benne, ezért ez nem teljes
                vagyonváltozás.
              </p>
            </>
          ) : (
            <p className="mt-2 text-[13px] text-[#6E6A82]">
              Nincs dátumozott mozgás rögzítve, ezért változást nem tudunk mutatni — a fenti
              összeg a jelenlegi állapot.
            </p>
          )}
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-1 border-t border-white/35 pt-3">
        {notes.map((note) => (
          <p key={note} className="text-[13px] text-[#E4E0FF]">
            {note}
          </p>
        ))}
      </div>
    </HeroCard>
  );
}

export function DashboardNetWorthEmpty() {
  return (
    <EmptyState
      icon={Landmark}
      title="Még nincs miből nettó vagyont számolni"
      description="Rögzíts számlát vagy célt a Megtakarításokban, tartozást a Tartozásokban, vagy kintlévőséget — amint van adat, itt jelenik meg a vagyon, a vésztartalék és a célok sorrendje."
    />
  );
}

/** Emergency cover + savings rate for the selected month, with sources. */
export function DashboardSavingsSummaryPanel({
  data,
  monthLabel,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
}) {
  const { emergency, savingsRate } = data;
  return (
    <InsightPanel
      title="Megtakarítás röviden"
      description={`${monthLabel} · a rögzített mozgások és bevételek alapján`}
      icon={PiggyBank}
      rows={[
        {
          label: 'Ebben a hónapban elrakva (nettó)',
          hint: 'Számlákra és célokra befizetve, mínusz kivéve',
          value: signedHUF(savingsRate.netPutAside),
        },
        {
          label: 'Megtakarítási arány',
          hint:
            savingsRate.percent === null
              ? 'Nincs befolyt bevétel ebben a hónapban'
              : `A befolyt ${formatHUF(savingsRate.incomeReceived)} bevételből`,
          value: savingsRate.percent === null ? '—' : percentHu(savingsRate.percent),
          emphasis: true,
        },
        {
          label: 'Vésztartalék',
          hint: reserveSourceText(data),
          value: formatHUF(emergency.reserve),
        },
        {
          label: 'Vésztartalék fedezete',
          hint:
            emergency.monthsCovered === null
              ? 'Ehhez a hónaphoz nincs rögzített fix kiadás'
              : `Havi ${formatHUF(emergency.monthlyFixedCosts)} fix kiadással számolva · cél ${emergency.targetMonths} hónap (${formatHUF(emergency.targetAmount ?? 0)})`,
          value:
            emergency.monthsCovered === null ? '—' : monthsHu(emergency.monthsCovered),
          emphasis: true,
        },
        ...(emergency.missingAmount !== null && emergency.missingAmount > 0
          ? [
              {
                label: 'Hiányzik a célhoz',
                value: formatHUF(emergency.missingAmount),
              },
            ]
          : []),
      ]}
      footer={
        emergency.percentOfTarget !== null ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] text-[#6E6A82]">
                Cél: {emergency.targetMonths} hónap · {formatHUF(emergency.targetAmount ?? 0)}
              </span>
              <StatusPill
                status={
                  emergency.percentOfTarget >= 100
                    ? 'success'
                    : emergency.percentOfTarget >= 50
                      ? 'info'
                      : 'warning'
                }
              >
                {Math.round(emergency.percentOfTarget)}%-on állunk
              </StatusPill>
            </div>
            <ProgressBar
              value={Math.max(0, emergency.reserve)}
              max={emergency.targetAmount ?? 0}
              size="md"
              tone="thresholds"
            />
          </div>
        ) : undefined
      }
    />
  );
}

const GOAL_STEP_TITLES: Record<GoalStep['id'], string> = {
  emergency: 'Vésztartalék feltöltése',
  'expensive-debt': 'Drága tartozás visszafizetése',
  'tax-advantaged': 'Adóoptimalizált befizetés',
  investment: 'Befektetés növelése',
};

function goalStepDetail(step: GoalStep): string {
  switch (step.id) {
    case 'emergency': {
      const fund = step.emergency;
      if (!fund || fund.monthsCovered === null) {
        return 'A fedezethez rögzített fix kiadás kell ebben a hónapban.';
      }
      if (fund.missingAmount === 0) {
        return `${monthsHu(fund.monthsCovered)} fedezet megvan (${formatHUF(fund.reserve)}), a ${fund.targetMonths} hónapos cél teljesült.`;
      }
      return `Most ${monthsHu(fund.monthsCovered)} (${formatHUF(fund.reserve)}); a ${fund.targetMonths} hónapos célhoz hiányzik ${formatHUF(fund.missingAmount ?? 0)}.`;
    }
    case 'expensive-debt': {
      if (step.expensiveDebt) {
        const debt = step.expensiveDebt;
        return `${debt.name}: ${formatHUF(debt.remaining)} hátra, ${percentHu(debt.annualInterestRate)} kamat — havonta kb. ${formatHUF(debt.monthlyInterestCost)} kamatba kerül.`;
      }
      if ((step.debtsRemaining ?? 0) <= 0) return 'Nincs hátra lévő tartozás.';
      if (step.highestDebtRate === null || step.highestDebtRate === undefined) {
        return `${formatHUF(step.debtsRemaining ?? 0)} tartozás van, de kamat nincs rögzítve hozzá, ezért nem tudjuk, melyik a drága.`;
      }
      return `Nincs ${EXPENSIVE_DEBT_RATE_PERCENT}% feletti kamatú tartozás; a legmagasabb rögzített kamat ${percentHu(step.highestDebtRate)}.`;
    }
    case 'tax-advantaged': {
      if (step.taxAdvantagedAmount === null || step.taxAdvantagedAmount === undefined) {
        return 'Nincs rögzített NYESZ, TBSZ, egészségpénztár vagy önkéntes nyugdíjpénztár az adatokban, ezért erre nincs számunk.';
      }
      return `Ilyen számlán jelenleg ${formatHUF(step.taxAdvantagedAmount)} van. Hogy mennyi fér még bele adókedvezménnyel, az adatokból nem látszik.`;
    }
    case 'investment': {
      const total = step.investmentsTotal ?? 0;
      return total > 0
        ? `Befektetésekben jelenleg ${formatHUF(total)} van; növelni az előző lépések után érdemes.`
        : 'Még nincs rögzített befektetés; az előző lépések után jön.';
    }
  }
}

function goalStepBadge(step: GoalStep) {
  if (step.status === 'done') return <StatusBadge kind="paid" label="Rendben" />;
  if (step.status === 'next') {
    return step.id === 'tax-advantaged' ||
      (step.id === 'expensive-debt' && step.highestDebtRate === null)
      ? <StatusBadge kind="pending" label="Következő · ellenőrizendő" />
      : <StatusBadge kind="pending" label="Következő lépés" />;
  }
  if (step.status === 'unknown') return <StatusBadge kind="pending" label="Nincs adat" />;
  return <StatusBadge kind="pending" label="Később" />;
}

/** Emergency → expensive debt → tax-advantaged → investment, on real numbers. */
export function DashboardGoalOrderPanel({ steps }: { steps: GoalStep[] }) {
  return (
    <InsightPanel
      title="Célok sorrendje a számok alapján"
      description="Vésztartalék, drága tartozás, adóoptimalizált befizetés, befektetés"
      icon={ListOrdered}
    >
      <ol className="flex flex-col divide-y divide-[#E6E3F2]">
        {steps.map((step, index) => (
          <li key={step.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <span
              aria-hidden
              className={classNames(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold',
                step.status === 'done'
                  ? 'bg-[#1E9E6A] text-white'
                  : step.status === 'next'
                    ? 'bg-[#6D5DF6] text-white'
                    : 'bg-[#EFEDFD] text-[#5748D6]',
              )}
            >
              {step.status === 'done' ? <CheckCircle2 size={14} /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#211D33]">
                  {GOAL_STEP_TITLES[step.id]}
                </span>
                {goalStepBadge(step)}
              </span>
              <span className="mt-0.5 block text-[13px] text-[#6E6A82]">
                {goalStepDetail(step)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </InsightPanel>
  );
}

/** Income-loss scenario: fixed costs keep running, reserve pays. */
export function DashboardStressTestPanel({
  data,
  monthLabel,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
}) {
  const { stressTest } = data;
  return (
    <InsightPanel
      title="Stresszteszt"
      description={`Forgatókönyv: ${stressTest.months} hónapig nincs bevétel, a fix kiadások mennek tovább`}
      icon={ShieldAlert}
      badge={
        stressTest.survives === null ? undefined : stressTest.survives ? (
          <StatusBadge kind="paid" label="A tartalék fedezi" />
        ) : (
          <StatusBadge kind="overdue" label="A tartalék nem elég" />
        )
      }
      rows={
        stressTest.totalFixedCosts === null
          ? undefined
          : [
              {
                label: 'Havi fix kiadás',
                hint: `${monthLabel} tervezett fix tételei és rezsije alapján, megtakarítási célok nélkül`,
                value: formatHUF(stressTest.monthlyFixedCosts),
              },
              {
                label: `${stressTest.months} hónap fix kiadása`,
                value: formatHUF(stressTest.totalFixedCosts),
              },
              {
                label: 'Vésztartalék',
                hint: reserveSourceText(data),
                value: formatHUF(stressTest.reserve),
              },
              {
                label: 'A tartalék fedezete',
                value:
                  stressTest.monthsCovered === null
                    ? '—'
                    : monthsHu(stressTest.monthsCovered),
                emphasis: true,
              },
              stressTest.survives
                ? {
                    label: `${stressTest.months} hónap után maradna`,
                    value: formatHUF(stressTest.reserveAfter ?? 0),
                    emphasis: true,
                  }
                : {
                    label: 'Hiány a forgatókönyv végén',
                    value: formatHUF(stressTest.shortfall ?? 0),
                    emphasis: true,
                  },
            ]
      }
      footer={
        stressTest.totalFixedCosts === null
          ? 'Ehhez a hónaphoz nincs rögzített fix kiadás, ezért a forgatókönyv nem számolható ki.'
          : 'Csak a fix kiadásokkal számolunk, vagyis azt feltételezzük, hogy a változó költés ilyenkor leáll. A befektetésekhez és a kintlévőséghez nem nyúlunk hozzá a forgatókönyvben.'
      }
    />
  );
}

/** Liquidity low point summary; the full calendar lives on the budget page. */
export function DashboardLiquiditySummaryPanel({
  calendar,
  monthLabel,
}: {
  calendar: LiquidityCalendarData | null;
  monthLabel: string;
}) {
  const Icon = calendar?.goesNegative ? TrendingDown : TrendingUp;
  return (
    <InsightPanel
      title="Likviditás · legalacsonyabb pont"
      description={`${monthLabel} · vetített egyenleg a még várható tételekkel`}
      icon={CalendarRange}
      badge={
        calendar?.goesNegative ? (
          <StatusBadge kind="overdue" label="Mínuszba megy" />
        ) : calendar ? (
          <StatusBadge kind="paid" label="Nem megy mínuszba" />
        ) : undefined
      }
      rows={
        calendar
          ? [
              {
                label: 'Induló egyenleg',
                hint: 'A költségvetés kézi egyenlege',
                value: formatHUF(calendar.startingBalance),
              },
              {
                label: 'Legalacsonyabb pont',
                hint: formatDate(calendar.lowestPoint.date),
                value: formatHUF(calendar.lowestPoint.balance),
                emphasis: true,
              },
              {
                label: 'Hónap vége',
                hint: formatDate(calendar.endDate),
                value: formatHUF(calendar.endingBalance),
              },
            ]
          : undefined
      }
      footer={
        calendar ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Icon size={13} aria-hidden className="text-[#5748D6]" />
            {calendar.goesNegative
              ? `A vetítés szerint ${formatDate(calendar.lowestPoint.date)} körül mínuszba megy az egyenleg — egy fizetést érdemes későbbre időzíteni, vagy előbbre hozni egy bevételt.`
              : 'A vetítés szerint az egyenleg végig pozitív marad ebben a hónapban.'}
            <Link href="/budget" className="font-bold text-[#5748D6] hover:underline">
              Napi likviditási naptár a Költségvetésben
            </Link>
          </span>
        ) : (
          'A likviditás a Költségvetés modul adataiból számolódik; az nincs bekapcsolva.'
        )
      }
    />
  );
}

export function DashboardReceivablesNote({ total }: { total: number }) {
  if (total <= 0) return null;
  return (
    <div className="flex items-start gap-3 rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD] px-4 py-3 text-[13px] text-[#211D33]">
      <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-white text-[#5748D6]">
        <HandCoins size={18} aria-hidden />
      </span>
      <span>
        <StatusPill status="primary">Kintlévőség: {formatHUF(total)}</StatusPill>{' '}
        Ez a nettó vagyon része, de nem azonnal elérhető pénz, ezért a vésztartalékba
        nem számít bele.
      </span>
    </div>
  );
}
