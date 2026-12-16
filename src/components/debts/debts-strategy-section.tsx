'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { formatHUF } from '@/utils';
import { debtsCalculations, type DebtWithPayoff } from '@/calculations/debts';
import { aiHelpers } from '@/helpers/ai-helpers';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { HELP } from '@/config/help';
import { IconPod, SectionPanel, StatusPill, metricLabelClassName, type IconPodTone } from '@/components/design';
import { motion } from 'motion/react';
import {
  RefreshCw,
  Mountain,
  Snowflake,
  Cpu,
  CalendarDays,
  Coins,
  AlertTriangle,
  Zap,
  Check,
  type LucideIcon,
} from 'lucide-react';
import type { AiDebtPlan } from '@/types';
import type { DebtStrategy, DebtsSettings } from '@/settings/debts';
import { useNotificationStore } from '@/stores/useNotificationStore';

type DebtsStrategySectionProps = {
  walletId: number | null;
  debtsSettings: DebtsSettings;
  debtsWithPayoff: DebtWithPayoff[];
  aiDebtPlan: AiDebtPlan | null;
  onAiPlanChange: (plan: AiDebtPlan | null) => void;
  farthestPayoff: { date: string | null; underwaterCount: number } | null;
  totalInterestRemaining: number;
};

export function DebtsStrategySection({
  walletId,
  debtsSettings,
  debtsWithPayoff,
  aiDebtPlan,
  onAiPlanChange,
  farthestPayoff,
  totalInterestRemaining,
}: DebtsStrategySectionProps) {
  const { addNotification } = useNotificationStore();
  const [strategy, setStrategy] = useState<DebtStrategy>(debtsSettings.default_strategy);
  const [extraMonthly, setExtraMonthly] = useState(debtsSettings.default_extra_monthly);
  const [isAiLoading, setIsAiLoading] = useState(false);

  useEffect(() => {
    setStrategy(debtsSettings.default_strategy);
    setExtraMonthly(debtsSettings.default_extra_monthly);
  }, [
    debtsSettings.default_extra_monthly,
    debtsSettings.default_strategy,
  ]);

  const orderedDebts = useMemo(
    () => debtsCalculations.orderByAiSchedule(debtsWithPayoff, aiDebtPlan),
    [aiDebtPlan, debtsWithPayoff],
  );

  const focusDebt = orderedDebts[0];

  const acceleration = useMemo(() => {
    if (!focusDebt || extraMonthly <= 0) return null;
    return debtsCalculations.computeAcceleration(
      focusDebt.remaining,
      focusDebt.annualInterestRate,
      focusDebt.minimumPayment,
      extraMonthly,
    );
  }, [extraMonthly, focusDebt]);

  const requestAiOptimize = useCallback(async () => {
    setIsAiLoading(true);
    try {
      const plan = await aiHelpers.getDebtOptimizationPlan(strategy, walletId);
      if (plan) {
        onAiPlanChange(plan);
      } else {
        addNotification('Az AI sorrend generálása nem sikerült.', 'error');
      }
    } finally {
      setIsAiLoading(false);
    }
  }, [addNotification, onAiPlanChange, strategy, walletId]);

  const strategyOptions: Array<{
    id: DebtStrategy;
    label: string;
    subtitle: string;
    description: string;
    icon: LucideIcon;
    tone: IconPodTone;
    bestFor: string;
  }> = [
    {
      id: 'avalanche',
      label: 'Avalanche (lavina)',
      subtitle: 'Legmagasabb kamatú elsőként',
      description:
        'A legnagyobb éves kamatú tartozást támadod először. Matematikailag a legkevesebb teljes kamatot fizeted.',
      icon: Mountain,
      tone: 'danger',
      bestFor: 'Ha a teljes költséget akarod minimalizálni.',
    },
    {
      id: 'snowball',
      label: 'Snowball (hólabda)',
      subtitle: 'Legkisebb összeg elsőként',
      description:
        'A legkisebb hátralékot zárod le először. Gyors sikerélmény, motiváló lendület.',
      icon: Snowflake,
      tone: 'info',
      bestFor: 'Ha pszichológiai lendület kell.',
    },
  ];

  return (
    <SectionPanel
      icon={Zap}
      title="Visszafizetési stratégia"
      info={HELP.debts.strategy}
      description="Válaszd ki, melyik módszer szerint rendezzük a tartozásokat. A kártyára koppintás csak kijelöl — nem történik befizetés és semmi nem módosul; a sorrend a gomb megnyomásával készül el."
      action={
        <TierGatedButton
          feature="ai"
          featureLabel="Tartozás-visszafizetési sorrend"
          variant={aiDebtPlan ? 'outline' : 'default'}
          size="sm"
          onClick={requestAiOptimize}
          disabled={isAiLoading}
          className="min-h-11 w-full sm:w-auto"
          aria-label={
            aiDebtPlan
              ? 'Visszafizetési sorrend újraszámítása a kiválasztott stratégiával'
              : 'Visszafizetési sorrend generálása a kiválasztott stratégiával'
          }
        >
          <RefreshCw size={12} className={classNames(isAiLoading && 'animate-spin')} />
          {isAiLoading ? 'Számítás…' : aiDebtPlan ? 'Újraszámítás' : 'Sorrend generálása'}
        </TierGatedButton>
      }
    >
      <div
        role="radiogroup"
        aria-label="Visszafizetési stratégia kiválasztása"
        className="mb-2 grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        {strategyOptions.map((opt) => {
          const Icon = opt.icon;
          const active = strategy === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${opt.label}: ${opt.subtitle}. Koppintásra csak kijelölődik, nem történik befizetés.`}
              onClick={() => setStrategy(opt.id)}
              className={classNames(
                'group relative min-h-11 overflow-hidden rounded-[10px] border p-4 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1673C4]/40',
                active
                  ? 'border-[#1673C4] bg-[#E3EEF9]'
                  : 'border-[#D9E2EF] bg-white hover:border-[#1673C4]/50',
              )}
            >
              <div className="flex items-start gap-3">
                <IconPod icon={Icon} tone={opt.tone} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      aria-hidden
                      className={classNames(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                        active ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40 text-transparent',
                      )}
                    >
                      <Check size={11} strokeWidth={3} />
                    </span>
                    <p className="text-sm font-semibold text-foreground">{opt.label}</p>
                    {active ? (
                      <StatusPill status="primary" size="xs">
                        kiválasztva
                      </StatusPill>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[0.7rem] font-medium text-muted-foreground">{opt.subtitle}</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground/90">{opt.description}</p>
                  <p className="mt-2 text-[0.7rem] italic text-foreground/70">{opt.bestFor}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <p className="mb-4 px-1 text-xs leading-relaxed text-muted-foreground" aria-live="polite">
        {aiDebtPlan && aiDebtPlan.strategy !== strategy
          ? `A lenti sorrend még a(z) ${aiDebtPlan.strategy === 'avalanche' ? 'Avalanche' : 'Snowball'} stratégiával készült. Az új választás érvényesítéséhez nyomd meg az „Újraszámítás” gombot — addig semmi nem változik.`
          : 'A kijelölés önmagában nem indít befizetést és nem módosítja a tartozásokat.'}
      </p>

      {!aiDebtPlan || orderedDebts.length === 0 ? (
        <div className="rounded-[10px] border border-dashed border-[#D9E2EF] bg-white p-4 text-center sm:px-5 sm:py-8">
          <div className="mb-3 flex justify-center">
            <IconPod icon={Cpu} tone="primary" />
          </div>
          <p className="text-sm font-medium text-foreground">
            Válassz stratégiát, majd kattints a „Sorrend generálása” gombra
          </p>
          <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
            Megkapod, melyik tartozásra koncentrálj, és kiszámítjuk, mennyit nyerhetsz, ha kicsivel többet
            fizetsz a fókusz hitelre.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white">
          <div className="grid grid-cols-1 divide-y divide-[#D9E2EF] bg-[#E3EEF9] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-4 py-3 flex items-center gap-3">
              <IconPod
                icon={aiDebtPlan.strategy === 'avalanche' ? Mountain : Snowflake}
                tone={aiDebtPlan.strategy === 'avalanche' ? 'danger' : 'info'}
              />
              <div className="min-w-0">
                <p className={metricLabelClassName()}>Stratégia</p>
                <p className="text-sm font-semibold text-foreground">
                  {aiDebtPlan.strategy === 'avalanche' ? 'Avalanche' : 'Snowball'}
                </p>
              </div>
            </div>
            {farthestPayoff?.date ? (
              <div className="px-4 py-3 flex items-center gap-3">
                <IconPod icon={CalendarDays} tone="success" />
                <div className="min-w-0">
                  <p className={metricLabelClassName()}>
                    Utolsó hitel lejárta
                  </p>
                  <p className="text-sm font-semibold text-foreground tabular-nums">
                    {debtsCalculations.formatPayoffDate(farthestPayoff.date)}
                  </p>
                </div>
              </div>
            ) : null}
            {totalInterestRemaining > 0 ? (
              <div className="px-4 py-3 flex items-center gap-3">
                <IconPod icon={Coins} tone="warning" />
                <div className="min-w-0">
                  <p className={metricLabelClassName()}>
                    Hátralévő kamat (jelenlegi minimumon)
                  </p>
                  <p className="text-sm font-bold text-[#9A5F04] tabular-nums">
                    {formatHUF(totalInterestRemaining)}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="border-t border-border">
            <div className="grid grid-cols-[36px_minmax(0,1fr)_auto] sm:grid-cols-[48px_1fr_140px_180px_180px] gap-3 px-4 py-2.5 bg-muted/30 border-b border-border">
              <span className={metricLabelClassName()}>#</span>
              <span className={metricLabelClassName()}>Tartozás</span>
              <span className={metricLabelClassName('text-right')}>Hátralévő</span>
              <span className={metricLabelClassName('text-right', 'hidden', 'sm:block')}>Havi részlet</span>
              <span className={metricLabelClassName('text-right', 'hidden', 'sm:block')}>Lejár</span>
            </div>
            {orderedDebts.map((d, idx) => (
              <motion.div
                key={d.id}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.04 }}
                className="grid grid-cols-[36px_minmax(0,1fr)_auto] sm:grid-cols-[48px_1fr_140px_180px_180px] gap-3 px-4 py-3 items-center group hover:bg-muted/30 transition-colors border-b border-border last:border-b-0"
              >
                <div
                  className={classNames(
                    'flex h-[34px] w-[34px] items-center justify-center rounded-[11px] text-xs font-bold',
                    idx === 0
                      ? 'bg-[#1673C4] text-white'
                      : 'bg-[#E3EEF9] text-[#125E9F]',
                  )}
                >
                  {idx + 1}
                </div>
                <div className="min-w-0">
                  <div className="break-words text-sm font-medium text-foreground">{d.name}</div>
                  {idx === 0 ? (
                    <span className={metricLabelClassName('text-primary', 'inline-flex', 'items-center', 'gap-1', 'mt-0.5')}>
                      <Zap size={9} strokeWidth={2.4} aria-hidden /> ide tedd a plusz pénzt
                    </span>
                  ) : null}
                  <span className="mt-0.5 block text-[0.65rem] text-muted-foreground tabular-nums sm:hidden">
                    {d.minimumPayment ? `Havi ${formatHUF(d.minimumPayment)}` : 'Nincs havi részlet'}
                    {d.annualInterestRate
                      ? ` · ${String(d.annualInterestRate).replace('.', ',')}% / év`
                      : ''}
                    {' · '}
                    {d.payoff.isUnderwater
                      ? 'nincs vége'
                      : `lejár ${debtsCalculations.formatPayoffDate(d.payoff.payoffDate)}`}
                  </span>
                </div>
                <div className="shrink-0 whitespace-nowrap text-right tabular-nums">
                  <span className="text-sm font-semibold text-foreground">{formatHUF(d.remaining)}</span>
                </div>
                <div className="text-right tabular-nums hidden sm:block">
                  <span className="text-sm font-medium text-foreground">
                    {d.minimumPayment ? formatHUF(d.minimumPayment) : '—'}
                  </span>
                  {d.annualInterestRate ? (
                    <div className="text-[0.65rem] text-muted-foreground">{String(d.annualInterestRate).replace('.', ',')}% / év</div>
                  ) : null}
                </div>
                <div className="text-right tabular-nums hidden sm:block">
                  {d.payoff.isUnderwater ? (
                    <span className="inline-flex items-center gap-1 text-xs text-[#B42332] font-medium">
                      <AlertTriangle size={11} /> nincs vége
                    </span>
                  ) : (
                    <>
                      <div className="text-sm font-medium text-foreground">
                        {debtsCalculations.formatPayoffDate(d.payoff.payoffDate)}
                      </div>
                      <div className="text-[0.65rem] text-muted-foreground">{debtsCalculations.formatTerm(d.payoff.months)}</div>
                    </>
                  )}
                </div>
              </motion.div>
            ))}
          </div>

          {focusDebt && !focusDebt.payoff.isUnderwater ? (
            <div className="border-t border-[#D9E2EF] bg-[#E3EEF9] p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-3">
                <Zap size={14} className="text-primary" strokeWidth={2.2} />
                <p className="text-sm font-semibold text-foreground inline-flex items-center gap-1.5">
                  Mit nyersz, ha többet fizetsz a fókusz hitelre?
                  <InfoTooltip content={HELP.debts.extraPayment} />
                </p>
              </div>
              <p className="text-[0.78rem] text-muted-foreground mb-3 leading-relaxed">
                A „{focusDebt.name}” hitelre extra havi befizetés. A többi hitelnél a minimum marad.
              </p>
              <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {[10000, 25000, 50000, 100000, 250000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    aria-pressed={extraMonthly === amt}
                    aria-label={`Extra havi befizetés: ${formatHUF(amt)}${extraMonthly === amt ? ' (kiválasztva, koppintásra kikapcsol)' : ''}`}
                    onClick={() => setExtraMonthly((cur) => (cur === amt ? 0 : amt))}
                    className={classNames(
                      'inline-flex min-h-11 items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap shrink-0 transition-colors sm:min-h-0',
                      extraMonthly === amt
                        ? 'border-[#1673C4] bg-[#1673C4] text-white'
                        : 'border-[#D9E2EF] bg-white text-[#13233B] hover:border-[#1673C4]/50',
                    )}
                  >
                    +{formatHUF(amt)}/hó
                  </button>
                ))}
              </div>
              {acceleration ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-[10px] border border-[#D9E2EF] bg-white p-4">
                    <p className={metricLabelClassName()}>Új lejárat</p>
                    <p className="text-base font-semibold text-foreground tabular-nums mt-0.5">
                      {debtsCalculations.formatPayoffDate(acceleration.newPayoffDate)}
                    </p>
                    <p className="text-[0.7rem] text-muted-foreground">{debtsCalculations.formatTerm(acceleration.newTotalMonths)}</p>
                  </div>
                  <div className="rounded-[10px] border border-[#D9E2EF] bg-[#E7F6EE] p-4">
                    <p className={metricLabelClassName('text-[#177A4C]')}>Megspórolt idő</p>
                    <p className="text-base font-extrabold text-[#177A4C] tabular-nums mt-0.5">
                      {debtsCalculations.formatTerm(acceleration.monthsSaved)}
                    </p>
                    <p className="text-[13px] text-[#177A4C]">ennyivel hamarabb fizeted le</p>
                  </div>
                  <div className="rounded-[10px] border border-[#D9E2EF] bg-[#E7F6EE] p-4">
                    <p className={metricLabelClassName('text-[#177A4C]')}>Megspórolt kamat</p>
                    <p className="text-base font-extrabold text-[#177A4C] tabular-nums mt-0.5">
                      {formatHUF(acceleration.interestSaved)}
                    </p>
                    <p className="text-[13px] text-[#177A4C]">teljes futamidőre</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">Válassz egy extra összeget, hogy lásd a hatást.</p>
              )}
            </div>
          ) : null}
        </div>
      )}
    </SectionPanel>
  );
}
