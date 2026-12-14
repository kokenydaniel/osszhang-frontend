'use client';

import Link from 'next/link';
import classNames from 'classnames';
import {
  CalendarClock,
  CheckCircle2,
  Landmark,
  ListOrdered,
  PiggyBank,
  Wallet,
} from 'lucide-react';
import {
  EmptyState,
  HeroCard,
  InsightPanel,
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
import { formatDate, formatHUF } from '@/utils';
import { toHuf } from '@/utils/money';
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
import type { DashboardUnpaidItem } from '@/helpers/dashboard-types';

/**
 * Dashboard decision panels. One figure, one place: the old layout
 * repeated net worth / emergency / savings rate in a KPI strip, a
 * hero and a summary panel, and balance/pending/remaining/overdue in
 * two more metric strips. Now each number lives in exactly one panel
 * with its formula as the subtitle, and the supporting detail sits in
 * collapsible panels so nothing is lost, just not shouted twice. The
 * decision panel and the payables stay visible; net worth, emergency
 * cover and the goal order start collapsed to their total/status, and
 * every long explanation sits behind "Hogyan jön ki?".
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
}: {
  label: string;
  hint?: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex flex-col gap-y-0.5 py-1.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between sm:gap-x-3">
      <span className="min-w-0 flex-1 break-words text-[13px] text-muted-foreground">
        {label}
        {hint ? <span className="block break-words text-xs">{hint}</span> : null}
      </span>
      <span
        className={classNames(
          'max-w-full break-words tabular-nums text-foreground [overflow-wrap:anywhere] max-sm:self-start sm:shrink-0 sm:whitespace-nowrap sm:text-right',
          emphasis ? 'text-base font-extrabold' : 'text-sm font-semibold',
        )}
      >
        {value}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Decision panel: még elkölthető + forecast + liquidity low + balance source
// ---------------------------------------------------------------------------

export interface DashboardDecisionData {
  monthLabel: string;
  stillSpendable: StillSpendable;
  dailyAllowance: DailyAllowance;
  forecast: MonthEndForecast | null;
  expectedIncomeRemaining: number;
  liquidity: LiquidityCalendarData | null;
}

export function DashboardDecisionPanel({
  data,
  balanceSource,
}: {
  data: DashboardDecisionData;
  /** Live bank/manual balance source; drives every balance wording here. */
  balanceSource: DashboardBalanceSource;
}) {
  const { monthLabel, stillSpendable, dailyAllowance, forecast, liquidity } = data;
  const forecastBalance = forecast?.projectedMonthEndBalance ?? null;
  const balanceLabel = balanceSource.shortLabel;

  return (
    <HeroCard
      label={`Még elkölthető · ${monthLabel}`}
      value={formatHUF(stillSpendable.amount)}
      negative={stillSpendable.isNegative}
      icon={Wallet}
      className="min-w-0 max-sm:[&_dl]:grid-cols-1 [&_dd]:break-words [&_dd]:[overflow-wrap:anywhere]"
      hint={`${balanceSource.label} ${formatHUF(stillSpendable.balance)} − még fizetendő ${formatHUF(stillSpendable.stillExpected)} − tartalékba félretett ${formatHUF(stillSpendable.reservesTotal)}`}
      note={
        stillSpendable.isNegative ? (
          <>A {balanceLabel} {formatHUF(stillSpendable.shortfall)}-tal kevesebb, mint ami még fizetendő és félretett.</>
        ) : dailyAllowance.dailyAmount !== null ? (
          <>
            Ez a hátralévő {dailyAllowance.daysRemaining} napra napi{' '}
            {formatHUF(dailyAllowance.dailyAmount)} keretet ad.
          </>
        ) : undefined
      }
      stats={[
        {
          label: 'Hónap végi előrejelzés',
          value: forecastBalance === null ? '—' : formatHUF(forecastBalance),
          hint:
            forecast === null
              ? 'csak az aktuális hónapra számolható'
              : `${balanceLabel} + még várható bevétel − előrejelzett költés − fizetetlen tartalék`,
          tone: forecastBalance !== null && forecastBalance < 0 ? 'danger' : 'default',
        },
        {
          label: 'Likviditási mélypont',
          value: liquidity ? formatHUF(liquidity.lowestPoint.balance) : '—',
          hint: liquidity
            ? `${formatDate(liquidity.lowestPoint.date)} · napi vetítés a határidők alapján`
            : 'a Költségvetés adataiból számolódik',
          tone: liquidity?.goesNegative ? 'danger' : 'default',
        },
        {
          label: 'Egyenleg forrása',
          value: formatHUF(stillSpendable.balance),
          hint: balanceSource.hint,
          tone: balanceSource.tone,
        },
      ]}
    >
      <div className="mt-4 flex flex-col gap-2">
        <DashboardHowItWorks
          id="decision-how"
          summary="Hogyan jön ki? A három szám nem ugyanaz"
          variant="onDark"
        >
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
              <strong>Likviditási mélypont</strong> (
              {formatHUF(liquidity.lowestPoint.balance)},{' '}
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
    </HeroCard>
  );
}

// ---------------------------------------------------------------------------
// Upcoming / overdue
// ---------------------------------------------------------------------------

export function DashboardUpcomingPanel({
  items,
  todayStr,
  exchangeRates,
  stillExpectedTotal,
  monthLabel,
}: {
  /** Same list the "Közelgő kifizetések" widget below shows in detail. */
  items: DashboardUnpaidItem[];
  todayStr: string;
  exchangeRates: Record<string, number>;
  /** Everything still to pay this month (stillSpendable.stillExpected). */
  stillExpectedTotal: number;
  monthLabel: string;
}) {
  const sumHuf = (list: DashboardUnpaidItem[]) =>
    Math.round(list.reduce((s, item) => s + toHuf(item.amount, item.currency, exchangeRates), 0));
  const overdue = items.filter((item) => item.dueDate < todayStr);
  const upcoming = items.filter((item) => item.dueDate >= todayStr);

  return (
    <InsightPanel
      title="Fizetendők"
      description={`${monthLabel} · lejárt és a következő 3 napban esedékes tételek`}
      icon={CalendarClock}
      className="min-w-0 [&_dl>div]:max-sm:flex-col [&_dl>div]:max-sm:items-start [&_dl>div]:max-sm:gap-1 [&_dd]:max-sm:max-w-full [&_dd]:max-sm:text-left [&_dd]:break-words [&_dd]:[overflow-wrap:anywhere]"
      tone={overdue.length > 0 ? 'danger' : 'warning'}
      badge={
        overdue.length > 0 ? (
          <StatusBadge kind="overdue" label={`${overdue.length} lejárt`} />
        ) : (
          <StatusBadge kind="paid" label="Nincs lejárt" />
        )
      }
      rows={[
        {
          label: 'Lejárt',
          hint: overdue.length > 0 ? `${overdue.length} tétel határideje elmúlt` : 'nincs rendezetlen lejárt tétel',
          value: formatHUF(sumHuf(overdue)),
          emphasis: overdue.length > 0,
        },
        {
          label: 'Következő 3 napban esedékes',
          hint: upcoming.length > 0 ? `${upcoming.length} tétel` : 'nincs közeli határidő',
          value: formatHUF(sumHuf(upcoming)),
        },
        {
          label: 'Még fizetendő összesen a hónapban',
          hint: 'ez vonódik le a még elkölthetőből',
          value: formatHUF(stillExpectedTotal),
          emphasis: true,
        },
      ]}
      footer={
        <span>
          A tételek listája lent, a „Közelgő kifizetések” alatt van, ott jelölhetők
          kifizetettnek.{' '}
          <Link href="/budget" className="inline-flex min-h-11 items-center font-bold text-accent-foreground hover:underline">
            Költségvetés megnyitása
          </Link>
        </span>
      }
    />
  );
}

// ---------------------------------------------------------------------------
// Net worth breakdown
// ---------------------------------------------------------------------------

export function DashboardNetWorthPanel({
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
    <DashboardCollapsiblePanel
      id="net-worth"
      title="Nettó vagyon"
      summary={formatHUF(breakdown.netWorth)}
      description="Számlák + célok + befektetések + kintlévőség − tartozások, a jelenlegi egyenlegek alapján"
      icon={Landmark}
    >
      <p className="break-words text-[34px] font-extrabold leading-none tracking-[-0.02em] tabular-nums text-foreground [overflow-wrap:anywhere] max-sm:text-[28px]">
        {formatHUF(breakdown.netWorth)}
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
    </DashboardCollapsiblePanel>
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

export function DashboardEmergencySavingsPanel({
  data,
  monthLabel,
}: {
  data: DashboardNetWorth;
  monthLabel: string;
}) {
  const { emergency, savingsRate, stressTest } = data;

  return (
    <DashboardCollapsiblePanel
      id="emergency-savings"
      title="Vésztartalék és félretétel"
      summary={
        emergency.monthsCovered === null
          ? formatHUF(emergency.reserve)
          : `${monthsHu(emergency.monthsCovered)} fedezet`
      }
      description={`${monthLabel} · fedezet = tartalék ÷ e havi tervezett fix kiadás`}
      icon={PiggyBank}
      badge={
        emergency.monthsCovered === null ? undefined : emergency.missingAmount === 0 ? (
          <StatusPill status="success">Cél megvan</StatusPill>
        ) : (
          <StatusPill status="warning">Cél alatt</StatusPill>
        )
      }
    >
      <div className="divide-y divide-border">
        <Row
          label="Vésztartalék fedezete"
          hint={
            emergency.monthsCovered === null
              ? 'ehhez a hónaphoz nincs rögzített fix kiadás, ezért nem számolható'
              : `${formatHUF(emergency.reserve)} tartalék ÷ ${formatHUF(emergency.monthlyFixedCosts)} havi fix kiadás`
          }
          value={emergency.monthsCovered === null ? '—' : monthsHu(emergency.monthsCovered)}
          emphasis
        />
        <Row
          label="Havi fix kiadás (nevező)"
          hint="e hónap tervezett fix tételei + rezsiszámlák saját része"
          value={formatHUF(emergency.monthlyFixedCosts)}
        />
        {emergency.targetAmount !== null ? (
          <Row
            label={`Cél: ${emergency.targetMonths} hónap`}
            hint={
              emergency.missingAmount !== null && emergency.missingAmount > 0
                ? `hiányzik még ${formatHUF(emergency.missingAmount)}`
                : 'a cél teljesült'
            }
            value={formatHUF(emergency.targetAmount)}
          />
        ) : null}
      </div>

      {emergency.percentOfTarget !== null && emergency.targetAmount !== null ? (
        <div className="mt-2 flex flex-col gap-1.5">
          <ProgressBar
            value={Math.max(0, emergency.reserve)}
            max={emergency.targetAmount}
            size="md"
            tone="thresholds"
          />
          <p className="text-xs text-muted-foreground">
            A {emergency.targetMonths} hónapos cél {Math.round(emergency.percentOfTarget)}%-a
            van meg.
          </p>
        </div>
      ) : null}


      <div className="mt-4 border-t border-border pt-3">
        <p className="text-[13px] font-bold text-foreground">
          Félretétel · {monthLabel}
        </p>
        <div className="mt-1 divide-y divide-border">
          <Row
            label="Bruttó félretétel"
            hint="számlákra és célokra befizetett tételek összege"
            value={formatHUF(savingsRate.grossPutAside)}
          />
          <Row
            label="Kivétel"
            hint="számlákról és célokról kivett tételek összege"
            value={`−${formatHUF(savingsRate.withdrawals)}`}
          />
          <Row
            label="Nettó félretétel"
            hint="bruttó félretétel − kivétel: ennyi maradt ténylegesen félretéve"
            value={signedHUF(savingsRate.netPutAside)}
          />
          <Row
            label="Befolyt bevétel"
            hint="ebben a hónapban ténylegesen beérkezett bevétel"
            value={formatHUF(savingsRate.incomeReceived)}
          />
          <Row
            label="Bruttó félretételi arány"
            hint={
              savingsRate.grossPercent === null
                ? 'nincs befolyt bevétel ebben a hónapban'
                : `${formatHUF(savingsRate.grossPutAside)} ÷ ${formatHUF(savingsRate.incomeReceived)}`
            }
            value={savingsRate.grossPercent === null ? '—' : percentHu(savingsRate.grossPercent)}
            emphasis
          />
          <Row
            label="Nettó arány"
            hint={
              savingsRate.netPercent === null
                ? 'nincs befolyt bevétel ebben a hónapban'
                : `${signedHUF(savingsRate.netPutAside)} ÷ ${formatHUF(savingsRate.incomeReceived)}`
            }
            value={savingsRate.netPercent === null ? '—' : percentHu(savingsRate.netPercent)}
          />
        </div>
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
            <strong>Félretételi arány:</strong> a bruttó arány a fő szám (bruttó félretétel ÷
            befolyt bevétel), mert ha sokat tettél félre, majd egy célt kifizettél a
            megtakarításból, a nettó arány közel nullát mutatna. Figyelem: két beszámító
            számla közötti átvezetés a bruttó félretételt és a kivételt is ugyanannyival
            növeli — a nettó félretételt és a nettó arányt nem torzítja.
          </p>
        </DashboardHowItWorks>
      </div>
    </DashboardCollapsiblePanel>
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
export function DashboardGoalOrderPanel({ steps }: { steps: GoalStep[] }) {
  const nextStep = steps.find((step) => step.status === 'next');
  return (
    <DashboardCollapsiblePanel
      id="goal-order"
      title="Célok sorrendje a számok alapján"
      summary={
        nextStep
          ? `Következő: ${GOAL_STEP_TITLES[nextStep.id]}`
          : 'Minden lépés rendben'
      }
      description="Vésztartalék, drága tartozás, adóoptimalizált befizetés, befektetés"
      icon={ListOrdered}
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
    </DashboardCollapsiblePanel>
  );
}

