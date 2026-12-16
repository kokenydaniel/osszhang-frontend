'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import classNames from 'classnames';
import { CheckCircle2, Landmark } from 'lucide-react';
import {
  EmptyState,
  ProgressBar,
  SegmentedBar,
  Sparkline,
  StatusBadge,
  StatusPill,
} from '@/components/design';
import {
  DashboardCollapsiblePanel,
  DashboardHowItWorks,
} from './dashboard-collapsible-panel';
import type { DashboardBalanceSource } from '@/helpers/dashboard-calculations';
import { formatDate, formatHUF, formatNumber } from '@/utils';
import type {
  DailyAllowance,
  LiquidityCalendar as LiquidityCalendarData,
  MonthEndForecast,
  StillSpendable,
} from '@/calculations/budget-insights';
import {
  EXPENSIVE_DEBT_RATE_PERCENT,
  type DashboardNetWorth,
  type GoalStep,
} from '@/calculations/net-worth';

/**
 * Dashboard panels in the normal-dashboard layout: KPI row, forecast
 * strip, net worth, emergency cover and goal order. Each figure lives
 * in exactly one place with its formula; the main panels start open,
 * only the goal order and the long explanations collapse.
 */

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

function Row({
  label,
  hint,
  value,
  emphasis,
  tone,
}: {
  label: string;
  hint?: string;
  value: string;
  emphasis?: boolean;
  /** Green only for a positive movement, red only for a negative one. */
  tone?: 'positive' | 'negative';
}) {
  return (
    <div className="flex flex-row items-center justify-between gap-x-3 py-1.5 sm:items-baseline">
      <span className="min-w-0 flex-1 text-[13px] text-muted-foreground">
        {label}
        {hint ? <span className="block text-xs">{hint}</span> : null}
      </span>
      <span
        className={classNames(
          'shrink-0 whitespace-nowrap tabular-nums sm:text-right',
          emphasis ? 'text-base font-extrabold' : 'text-sm font-semibold',
          tone === 'positive' && 'text-[#177A4C]',
          tone === 'negative' && 'text-[#C62828]',
          !tone && 'text-foreground',
        )}
      >
        {value}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI row: the decision figures once, in one row (preview layout)
// ---------------------------------------------------------------------------

export interface DashboardKpiData {
  monthLabel: string;
  balance: number;
  stillSpendable: StillSpendable;
  /** Daily allowance from the still-spendable figure; null when not computable. */
  dailyAmount: number | null;
  /** Unpaid items due within 7 days, overdue included. */
  dueWithin7Total: number;
  dueWithin7Count: number;
  overdueCount: number;
  /** Liquid accounts + goals + investments; null when nothing recorded. */
  savingsTotal: number | null;
  emergencyMonths: number | null;
}

/**
 * Four decision figures only. Month income/expense live once in the
 * "Miért ennyi a pénzünk?" panel below, not as extra KPI cards.
 * Amounts never truncate: they wrap / shrink instead.
 */
export function DashboardKpiRow({
  data,
  balanceSource,
}: {
  data: DashboardKpiData;
  balanceSource: DashboardBalanceSource;
}) {
  const kpis: {
    label: string;
    value: string;
    note: ReactNode;
    hero?: boolean;
    tone?: 'negative';
  }[] = [
    {
      label: 'Egyenleg',
      value: formatHUF(data.balance),
      note: balanceSource.hint,
      hero: true,
    },
    {
      label: 'Még elkölthető',
      value: formatHUF(data.stillSpendable.amount),
      note:
        data.dailyAmount !== null
          ? `egyenleg − még fizetendő − tartalék · napi keret ${formatHUF(data.dailyAmount)}`
          : 'egyenleg − még fizetendő − tartalék',
      tone: data.stillSpendable.isNegative ? 'negative' : undefined,
    },
    {
      label: 'Esedékes 7 napon belül',
      value: formatHUF(data.dueWithin7Total),
      note:
        data.dueWithin7Count === 0 ? (
          'nincs tétel'
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {data.dueWithin7Count} tétel
            {data.overdueCount > 0 ? (
              <span className="inline-flex items-center rounded-full bg-[#FDECEC] px-2 py-0.5 text-[11px] font-extrabold text-[#C62828]">
                {data.overdueCount} lejárt
              </span>
            ) : null}
          </span>
        ),
    },
    {
      label: 'Megtakarítás összesen',
      value: data.savingsTotal === null ? '—' : formatHUF(data.savingsTotal),
      note:
        data.savingsTotal === null
          ? 'nincs rögzítve'
          : data.emergencyMonths !== null
            ? `vésztartalék: ${monthsHu(data.emergencyMonths)} fedezet`
            : 'számlák, célok, befektetések',
    },
  ];

  return (
    <section aria-label="Fő számok" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
      {kpis.map((kpi) => (
        <div
          key={kpi.label}
          className={classNames(
            'min-w-0 rounded-[10px] border p-3.5 sm:p-4',
            kpi.hero
              ? 'border-[#0B3D6E] bg-[#0B3D6E] text-white'
              : 'border-[#D9E2EF] bg-white text-[#13233B]',
          )}
        >
          <p
            className={classNames(
              'text-xs font-bold uppercase tracking-[0.04em]',
              kpi.hero ? 'text-[#B9D2EC]' : 'text-[#5A6B84]',
            )}
          >
            {kpi.label}
          </p>
          <p
            className={classNames(
              'mt-1.5 break-words text-[19px] font-extrabold tabular-nums leading-tight [overflow-wrap:anywhere] sm:text-[24px]',
              !kpi.hero && kpi.tone === 'negative' && 'text-[#C62828]',
            )}
          >
            {kpi.value}
          </p>
          <div
            className={classNames(
              'mt-0.5 text-xs leading-snug',
              kpi.hero ? 'text-[#B9D2EC]' : 'text-[#5A6B84]',
            )}
          >
            {kpi.note}
          </div>
        </div>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Income vs expense, last 6 months (paid/received only)
// ---------------------------------------------------------------------------

export interface DashboardMonthFlow {
  label: string;
  income: number;
  expense: number;
  /** Current, still-running month: bars are faded and labelled partial. */
  partial?: boolean;
}

function signedCompact(amount: number): string {
  if (amount === 0) return '0';
  return `${amount > 0 ? '+' : '−'}${formatNumber(Math.abs(amount))}`;
}

export function DashboardFlowChart({
  months,
  children,
}: {
  months: DashboardMonthFlow[];
  /** Forecast strip, rendered inside this card under the chart. */
  children?: ReactNode;
}) {
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expense]));
  const hasData = months.some((m) => m.income > 0 || m.expense > 0);
  return (
    <section
      aria-label="Bevétel és kiadás, utolsó 6 hónap"
      className="min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white p-4 sm:p-5"
    >
      <h2 className="text-[17px] font-bold leading-tight text-[#13233B]">
        Bevétel és kiadás, utolsó 6 hónap
      </h2>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#5A6B84]">
        <span>
          <i className="mr-1.5 inline-block h-3 w-3 rounded-[3px] bg-[#1E9E6A] align-[-1px]" />
          Bevétel (befolyt)
        </span>
        <span>
          <i className="mr-1.5 inline-block h-3 w-3 rounded-[3px] bg-[#1673C4] align-[-1px]" />
          Kiadás (kifizetett)
        </span>
        <span>oszlop alatt a hónap nettója (Ft)</span>
      </div>
      {hasData ? (
        <div className="mt-3 flex h-[190px] items-end gap-1.5 sm:gap-4">
          {months.map((month) => (
            <div
              key={month.label}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
              title={`${month.label}${month.partial ? ' (részleges)' : ''}: bevétel ${formatHUF(month.income)}, kiadás ${formatHUF(month.expense)}, nettó ${signedHUF(month.income - month.expense)}`}
            >
              <div
                className={classNames(
                  'flex h-[132px] items-end gap-1',
                  month.partial && 'opacity-45',
                )}
              >
                <div
                  className="w-3 rounded-t-[4px] bg-[#1E9E6A] sm:w-4"
                  style={{ height: `${Math.max(2, (month.income / max) * 132)}px` }}
                />
                <div
                  className="w-3 rounded-t-[4px] bg-[#1673C4] sm:w-4"
                  style={{ height: `${Math.max(2, (month.expense / max) * 132)}px` }}
                />
              </div>
              <span className="text-center text-xs font-semibold leading-tight text-[#5A6B84]">
                {month.label}
                {month.partial ? <span className="block text-[10px] font-bold">részleges</span> : null}
              </span>
              <span
                className={classNames(
                  'whitespace-nowrap text-[10px] font-extrabold tabular-nums leading-tight sm:text-[11.5px]',
                  month.income - month.expense > 0 && 'text-[#177A4C]',
                  month.income - month.expense < 0 && 'text-[#C62828]',
                  month.income - month.expense === 0 && 'text-[#5A6B84]',
                )}
              >
                {signedCompact(month.income - month.expense)}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm text-[#5A6B84]">
          Még nincs befolyt bevétel vagy kifizetett kiadás az utolsó 6 hónapban.
        </p>
      )}
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Forecast strip: month-end forecast, liquidity low, daily allowance.
// These used to live in the hero card that duplicated the KPI figures.
// ---------------------------------------------------------------------------

export interface DashboardDecisionData {
  monthLabel: string;
  stillSpendable: StillSpendable;
  dailyAllowance: DailyAllowance;
  forecast: MonthEndForecast | null;
  expectedIncomeRemaining: number;
  liquidity: LiquidityCalendarData | null;
}

export function DashboardForecastStrip({
  data,
  balanceSource,
  embedded = false,
}: {
  data: DashboardDecisionData;
  balanceSource: DashboardBalanceSource;
  /** Inside the flow-chart card: no own card shell, just a divider. */
  embedded?: boolean;
}) {
  const { stillSpendable, dailyAllowance, forecast, liquidity } = data;
  const forecastBalance = forecast?.projectedMonthEndBalance ?? null;
  const balanceLabel = balanceSource.shortLabel;
  const stats = [
    {
      label: 'Hónap végi előrejelzés',
      value: forecastBalance === null ? '—' : formatHUF(forecastBalance),
      hint:
        forecast === null
          ? 'csak az aktuális hónapra számolható'
          : 'egyenleg + várható bevétel − előrejelzett költés − tartalék',
      danger: forecastBalance !== null && forecastBalance < 0,
    },
    {
      label: 'Likviditási mélypont',
      value: liquidity ? formatHUF(liquidity.lowestPoint.balance) : '—',
      hint: liquidity
        ? `${formatDate(liquidity.lowestPoint.date)} · napi vetítés a határidők alapján`
        : 'a Költségvetés adataiból számolódik',
      danger: liquidity?.goesNegative ?? false,
    },
    {
      label: 'Napi keret',
      value:
        dailyAllowance.dailyAmount !== null ? formatHUF(dailyAllowance.dailyAmount) : '—',
      hint:
        dailyAllowance.dailyAmount !== null
          ? `még elkölthető ÷ hátralévő ${dailyAllowance.daysRemaining} nap`
          : stillSpendable.isNegative
            ? `az egyenleg ${formatHUF(stillSpendable.shortfall)}-tal kevesebb a kötelezettségeknél`
            : 'a hónap utolsó napja után nem számolható',
      danger: stillSpendable.isNegative,
    },
  ];

  const body = (
    <>
      <h3 className="text-[15px] font-bold leading-tight text-[#13233B]">Előrejelzés</h3>
      <div className="mt-2.5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.04em] text-[#5A6B84]">
              {stat.label}
            </p>
            <p
              className={classNames(
                'mt-1 break-words text-[19px] font-extrabold tabular-nums leading-tight [overflow-wrap:anywhere]',
                stat.danger ? 'text-[#C62828]' : 'text-[#0B3D6E]',
              )}
            >
              {stat.value}
            </p>
            <p className="mt-0.5 text-xs leading-snug text-[#5A6B84]">{stat.hint}</p>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <DashboardHowItWorks id="decision-how" summary="Hogyan jön ki? A három szám nem ugyanaz">
          <p>
            <strong>Még elkölthető</strong> = {balanceLabel}{' '}
            {formatHUF(stillSpendable.balance)} − még fizetendő{' '}
            {formatHUF(stillSpendable.stillExpected)} (fizetetlen tételek, a keretek el nem
            költött része és a fizetetlen rezsi saját része) − tartalékba félretett{' '}
            {formatHUF(stillSpendable.reservesTotal)} (a hónap összes tartaléka, fizetett és
            fizetetlen is, hogy a félretett pénz ne legyen kétszer elkölthető). Még várható
            bevételt nem számol bele.
            {dailyAllowance.dailyAmount !== null
              ? ` A napi keret a még elkölthető ÷ hátralévő ${dailyAllowance.daysRemaining} nap, ma is beleszámítva.`
              : ''}
          </p>
          {forecast && forecastBalance !== null ? (
            <p>
              <strong>Hónap végi előrejelzés</strong> = {balanceLabel}{' '}
              {formatHUF(stillSpendable.balance)} + még várható bevétel{' '}
              {formatHUF(data.expectedIncomeRemaining)} − előrejelzett hátralévő költés{' '}
              {formatHUF(forecast.projectedRemainingSpend)} − fizetetlen tartalék{' '}
              {formatHUF(forecast.unpaidReserves)}. A hátralévő költés: tervezett fix{' '}
              {formatHUF(forecast.fixedPlanned)} + változó költés az eddigi ütemmel (
              {formatHUF(forecast.variableSpentSoFar)} költés {forecast.daysElapsed} nap alatt,
              ebből {formatHUF(forecast.projectedVariableTotal)} jön ki a hónapra), mínusz a már
              kifizetett {formatHUF(forecast.paidSoFar)}.
            </p>
          ) : (
            <p>
              Hónap végi előrejelzés csak az aktuális hónapra van, mert a változó költés üteme
              abból számolódik.
            </p>
          )}
          {liquidity ? (
            <p>
              <strong>Likviditási mélypont</strong> ({formatHUF(liquidity.lowestPoint.balance)},{' '}
              {formatDate(liquidity.lowestPoint.date)}): napi vetítés az induló egyenlegtől (
              {formatHUF(liquidity.startingBalance)}) a hónap végéig (
              {formatHUF(liquidity.endingBalance)}). A várható bevétel a határidején érkezik, a
              fizetetlen tételek és rezsi a határidejükön mennek ki (a lejártak azonnal), a
              keretek el nem költött része egyenletesen oszlik el a hátralévő napokra, a
              fizetetlen tartalék a határidején távozik. Ez a legalacsonyabb napi záróegyenleg,
              nem a hónap végi összeg.
            </p>
          ) : null}
          <p>
            Mindhárom ugyanabból az induló egyenlegből indul. {balanceSource.explanation}
          </p>
        </DashboardHowItWorks>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div aria-label="Előrejelzés" className="mt-4 border-t border-[#D9E2EF] pt-3.5">
        {body}
      </div>
    );
  }
  return (
    <section
      aria-label="Előrejelzés"
      className="min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white p-4 sm:p-5"
    >
      {body}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Net worth breakdown
// ---------------------------------------------------------------------------

function NetWorthBody({
  data,
  monthLabel,
  excludedModules,
  balanceSource,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
  excludedModules: string[];
  balanceSource: DashboardBalanceSource;
}) {
  const { breakdown, currentMonthMovement, movements } = data;
  const hasMovementHistory = movements.some((m) => m.hasMovements);

  const notes: string[] = [
    `A költési egyenleg (${balanceSource.label.toLowerCase()} ${formatHUF(balanceSource.effectiveBalance)}) nem adódik hozzá: ugyanaz a pénz a számlákon is szerepelhet, így duplán számolódna. Ingatlan sincs benne.`,
  ];
  if (breakdown.receivablesTotal > 0) {
    notes.push(
      'A kintlévőség a vagyon része, de nem azonnal elérhető pénz, ezért a vésztartalékba nem számít bele.',
    );
  }
  if (breakdown.goalsTotal > 0) {
    notes.push('A célokra félretett pénz a vagyon része, de célhoz kötött, nem szabadon elkölthető.');
  }
  if (breakdown.excludedCount > 0) {
    notes.push(
      `A megtakarításba nem számító ${breakdown.excludedCount} tétel (${formatHUF(breakdown.excludedTotal)}) kimarad — így a vállalkozás pénze is, hacsak nincs beszámítva.`,
    );
  }
  if (breakdown.missingFxCurrencies.length > 0) {
    notes.push(`Árfolyam hiányában kimaradt: ${breakdown.missingFxCurrencies.join(', ')}.`);
  }
  if (excludedModules.length > 0) {
    notes.push(`Nem számolva (modul nincs bekapcsolva): ${excludedModules.join(', ')}.`);
  }

  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-[0.04em] text-[#5A6B84]">
        Nettó vagyon összetétele
      </p>

      {breakdown.assetsTotal > 0 ? (
        <SegmentedBar
          className="mt-2"
          ariaLabel="A vagyon összetétele tartozások nélkül"
          segments={[
            {
              label: 'Számlák (cél nélkül)',
              value: breakdown.liquidAccountsTotal,
              valueLabel: formatHUF(breakdown.liquidAccountsTotal),
            },
            {
              label: 'Célokra félretett',
              value: breakdown.goalsTotal,
              valueLabel: formatHUF(breakdown.goalsTotal),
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
          ]}
        />
      ) : null}
      <div className="divide-y divide-border">
        <Row label="Tartozások összesen" value={`−${formatHUF(breakdown.debtsTotal)}`} />
        <Row
          label={`Rögzített mozgás · ${monthLabel}`}
          hint="nettó félretétel + kintlévőség-mozgás + tartozásból visszafizetett"
          value={
            currentMonthMovement.hasMovements ? signedHUF(currentMonthMovement.total) : '—'
          }
          emphasis
          tone={
            !currentMonthMovement.hasMovements || currentMonthMovement.total === 0
              ? undefined
              : currentMonthMovement.total > 0
                ? 'positive'
                : 'negative'
          }
        />
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <DashboardHowItWorks id="net-worth-how" summary="Hogyan jön ki? A mozgás részletei és mi nincs benne">
          <p>
            <strong>Nettó vagyon</strong> = {formatHUF(breakdown.liquidAccountsTotal)} számla +{' '}
            {formatHUF(breakdown.goalsTotal)} cél + {formatHUF(breakdown.investmentsTotal)}{' '}
            befektetés + {formatHUF(breakdown.receivablesTotal)} kintlévőség −{' '}
            {formatHUF(breakdown.debtsTotal)} tartozás.
          </p>
          {currentMonthMovement.hasMovements ? (
            <p>
              {monthLabel}: számlákra/célokra nettó {signedHUF(currentMonthMovement.savingsMovement)}{' '}
              (bruttó félretétel {formatHUF(currentMonthMovement.savingsGrossPutAside)} −
              kivétel {formatHUF(currentMonthMovement.savingsWithdrawals)}), kintlévőség{' '}
              {signedHUF(currentMonthMovement.receivablesMovement)}, tartozásból visszafizetve{' '}
              {formatHUF(currentMonthMovement.debtRepaid)}.
            </p>
          ) : (
            <p>Ebben a hónapban nincs dátumozott mozgás rögzítve.</p>
          )}
          <p>
            Ez rögzített mozgás, nem teljes vagyonváltozás: a nyitó egyenlegeknek nincs
            dátumuk, a befektetések értékváltozása és az árfolyammozgás nincs benne. Ezért a
            mozgás nem vonható le a jelenlegi vagyonból az előző hónap vagyonaként.
          </p>
          {hasMovementHistory ? (
            <div>
              <p className="mb-1 font-bold text-foreground">
                Havi nettó mozgás · utolsó {movements.length} hónap
              </p>
              <Sparkline
                values={movements.map((m) => m.total)}
                width={220}
                height={44}
                className="h-auto w-full max-w-[220px]"
                stroke="var(--primary)"
                fill="var(--accent)"
                positive={currentMonthMovement.total >= 0}
              />
            </div>
          ) : null}
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </DashboardHowItWorks>
      </div>
    </div>
  );
}

export function DashboardNetWorthEmpty() {
  return (
    <EmptyState
      icon={Landmark}
      title="Még nincs miből nettó vagyont számolni"
      description="Rögzíts számlát vagy célt a Megtakarításokban, tartozást a Tartozásokban, vagy kintlévőséget — amint van adat, itt jelenik meg a vagyon bontása."
    />
  );
}

// ---------------------------------------------------------------------------
// Emergency reserve + savings rate (one panel, each figure once)
// ---------------------------------------------------------------------------

function reserveSourceText(data: DashboardNetWorth): string {
  if (data.reserve.source === 'named') {
    return 'A vésztartaléknak nevezett tétel számít tartaléknak.';
  }
  if (data.reserve.source === 'liquid-accounts') {
    return 'Külön vésztartalék nincs rögzítve, ezért minden beszámító, célhoz nem kötött számla egyenlege számít tartaléknak. A célokra félretett pénz, a befektetések, a kintlévőség és a költési egyenleg nem.';
  }
  return 'Nincs számla, amiből tartalék számolható lenne.';
}

function EmergencyBody({
  data,
  monthLabel,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
}) {
  const { emergency, savingsRate, stressTest } = data;

  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-[0.04em] text-[#5A6B84]">
        Vésztartalék fedezete
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-2">
        <span className="break-words text-[28px] font-extrabold leading-none tabular-nums text-[#0B3D6E] [overflow-wrap:anywhere]">
          {emergency.monthsCovered === null ? '—' : monthsHu(emergency.monthsCovered)}
        </span>
        {emergency.monthsCovered === null ? null : emergency.missingAmount === 0 ? (
          <StatusPill status="success">Cél megvan</StatusPill>
        ) : (
          <StatusPill status="warning">Cél alatt</StatusPill>
        )}
      </p>
      <p className="mt-1.5 text-[13px] leading-snug text-[#5A6B84]">
        {emergency.monthsCovered === null
          ? 'Ehhez a hónaphoz nincs rögzített fix kiadás, ezért a fedezet nem számolható.'
          : `${formatHUF(emergency.reserve)} tartalék ÷ ${formatHUF(emergency.monthlyFixedCosts)} havi fix kiadás`}
        {emergency.targetAmount !== null
          ? ` · cél ${emergency.targetMonths} hónap (${formatHUF(emergency.targetAmount)})${
              emergency.missingAmount !== null && emergency.missingAmount > 0
                ? `, hiányzik ${formatHUF(emergency.missingAmount)}`
                : ', teljesült'
            }`
          : ''}
      </p>

      {emergency.percentOfTarget !== null && emergency.targetAmount !== null ? (
        <div className="mt-2 flex flex-col gap-1.5">
          <ProgressBar
            value={Math.max(0, emergency.reserve)}
            max={emergency.targetAmount}
            size="md"
            tone="goal"
          />
          <p className="text-xs text-muted-foreground">
            A {emergency.targetMonths} hónapos cél {Math.round(emergency.percentOfTarget)}%-a
            van meg.
          </p>
        </div>
      ) : null}

      <div className="mt-3 divide-y divide-border border-t border-border pt-1">
        <Row
          label={`Nettó félretétel · ${monthLabel}`}
          hint={`bruttó ${formatHUF(savingsRate.grossPutAside)} − kivétel ${formatHUF(savingsRate.withdrawals)}`}
          value={signedHUF(savingsRate.netPutAside)}
          emphasis
          tone={
            savingsRate.netPutAside === 0
              ? undefined
              : savingsRate.netPutAside > 0
                ? 'positive'
                : 'negative'
          }
        />
        <Row
          label="Félretételi arány"
          hint={
            savingsRate.netPercent === null
              ? 'nincs befolyt bevétel ebben a hónapban'
              : `nettó félretétel ÷ befolyt bevétel (${formatHUF(savingsRate.incomeReceived)})`
          }
          value={savingsRate.netPercent === null ? '—' : percentHu(savingsRate.netPercent)}
        />
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <DashboardHowItWorks
          id="emergency-how"
          summary={`Hogyan jön ki? Mi számít tartaléknak? (${formatHUF(emergency.reserve)})`}
        >
          <p>
            <strong>Fedezet</strong> = tartalék {formatHUF(emergency.reserve)} ÷ havi fix
            kiadás {formatHUF(emergency.monthlyFixedCosts)}. A fix kiadás e hónap tervezett
            fix tételei (rezsi, lakhatás, hitel, biztosítás, előfizetés kategóriák,
            törlesztés- és biztosítási díj sorok) + a rezsiszámlák saját része;
            megtakarítási célok és változó költés nélkül. Egy hónap alapján, nem átlagból —
            szokatlan hónapban a fedezet is elmozdul.
          </p>
        <p>{reserveSourceText(data)}</p>
        {data.reserve.components.length > 0 ? (
          <div className="divide-y divide-border">
            {data.reserve.components.map((component) => (
              <Row
                key={`${component.kind}-${component.name}`}
                label={component.name}
                hint={component.kind === 'goal' ? 'cél' : 'számla'}
                value={formatHUF(component.amount)}
              />
            ))}
          </div>
        ) : null}
        <p>
          Ez a pénz a nettó vagyon számlái között már szerepel, nem azon felül van — a
          tartalék a vagyon egy része, nem plusz összeg.
        </p>
        {stressTest.totalFixedCosts !== null ? (
          <p>
            <strong className="text-foreground">Stresszteszt:</strong> ha{' '}
            {stressTest.months} hónapig nincs bevétel és csak a fix kiadások mennek (
            {formatHUF(stressTest.monthlyFixedCosts)} × {stressTest.months} ={' '}
            {formatHUF(stressTest.totalFixedCosts)}), a tartalékból{' '}
            {stressTest.survives
              ? `${formatHUF(stressTest.reserveAfter ?? 0)} maradna`
              : `${formatHUF(stressTest.shortfall ?? 0)} hiányozna`}
            . A változó költést ilyenkor leálltnak feltételezzük, a befektetésekhez és a
            kintlévőséghez nem nyúlunk.
          </p>
        ) : (
          <p>Stresszteszt fix kiadás nélkül nem számolható.</p>
        )}
          <p>
            <strong>Félretétel részletei ({monthLabel}):</strong> bruttó félretétel{' '}
            {formatHUF(savingsRate.grossPutAside)}, kivétel {formatHUF(savingsRate.withdrawals)},
            nettó {signedHUF(savingsRate.netPutAside)}, befolyt bevétel{' '}
            {formatHUF(savingsRate.incomeReceived)}; bruttó arány{' '}
            {savingsRate.grossPercent === null ? '—' : percentHu(savingsRate.grossPercent)},
            nettó arány{' '}
            {savingsRate.netPercent === null ? '—' : percentHu(savingsRate.netPercent)}.
          </p>
          <p>
            <strong>Félretételi arány:</strong> a bruttó arány a fő szám (bruttó félretétel ÷
            befolyt bevétel), mert ha sokat tettél félre, majd egy célt kifizettél a
            megtakarításból, a nettó arány közel nullát mutatna. Figyelem: két beszámító
            számla közötti átvezetés a bruttó félretételt és a kivételt is ugyanannyival
            növeli — a nettó félretételt és a nettó arányt nem torzítja.
          </p>
        </DashboardHowItWorks>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Goal order
// ---------------------------------------------------------------------------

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
      (step.id === 'expensive-debt' && step.highestDebtRate === null) ? (
      <StatusBadge kind="pending" label="Következő · ellenőrizendő" />
    ) : (
      <StatusBadge kind="pending" label="Következő lépés" />
    );
  }
  if (step.status === 'unknown') return <StatusBadge kind="pending" label="Nincs adat" />;
  return <StatusBadge kind="pending" label="Később" />;
}

/** Emergency → expensive debt → tax-advantaged → investment, on real numbers. */
function GoalOrderDetail({ steps }: { steps: GoalStep[] }) {
  const nextStep = steps.find((step) => step.status === 'next');
  return (
    <DashboardHowItWorks
      id="goal-order"
      summary={
        nextStep
          ? `Célok sorrendje · következő: ${GOAL_STEP_TITLES[nextStep.id]}`
          : 'Célok sorrendje · minden lépés rendben'
      }
    >
      <ol className="flex flex-col divide-y divide-border">
        {steps.map((step, index) => (
          <li key={step.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
            <span
              aria-hidden
              className={classNames(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold',
                step.status === 'done'
                  ? 'bg-[#1E9E6A] text-white'
                  : step.status === 'next'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-accent text-accent-foreground',
              )}
            >
              {step.status === 'done' ? <CheckCircle2 size={14} /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-foreground">
                  {GOAL_STEP_TITLES[step.id]}
                </span>
                {goalStepBadge(step)}
              </span>
              <span className="mt-0.5 block break-words text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
                {goalStepDetail(step)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </DashboardHowItWorks>
  );
}

/**
 * "Vagyon és tartalék" — one card: net-worth composition, debts and
 * monthly movement on the left; emergency cover, net set-aside and
 * rate on the right; goal order as one line with collapsed detail.
 * The net-worth amount lives once, in the card header.
 */
export function DashboardWealthCard({
  data,
  monthLabel,
  excludedModules,
  balanceSource,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
  excludedModules: string[];
  balanceSource: DashboardBalanceSource;
}) {
  const { breakdown } = data;
  return (
    <DashboardCollapsiblePanel
      id="wealth"
      defaultOpen
      collapseOnMobile
      title="Vagyon és tartalék"
      summary={formatHUF(breakdown.netWorth)}
      description="Nettó vagyon = számlák + célok + befektetések + kintlévőség − tartozások, a jelenlegi egyenlegek alapján, ingatlan nélkül"
      icon={Landmark}
      action={
        <Link
          href="/savings"
          className="-my-2 inline-flex min-h-11 shrink-0 items-center px-2 text-[13px] font-bold text-[#125E9F] hover:underline"
        >
          Megtakarítások
        </Link>
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <NetWorthBody
          data={data}
          monthLabel={monthLabel}
          excludedModules={excludedModules}
          balanceSource={balanceSource}
        />
        <EmergencyBody data={data} monthLabel={monthLabel} />
      </div>
      <div className="mt-4">
        <GoalOrderDetail steps={data.goalOrder} />
      </div>
    </DashboardCollapsiblePanel>
  );
}

