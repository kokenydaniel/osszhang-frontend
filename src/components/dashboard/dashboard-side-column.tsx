import Link from 'next/link';
import { formatHUF, formatNumber } from '@/utils';
import { EmptyState, IconPod, ProgressBar, StatusPill, type IconPodTone } from '@/components/design';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { Zap, Droplets, Flame, ChevronRight, PiggyBank, Calendar, Gauge, Landmark, type LucideIcon } from 'lucide-react';
import type { Investment } from '@/types';
import type { DashboardConsumptionItem, DashboardInvestmentPayout, DashboardModuleAccess } from '@/helpers/dashboard-types';

type Props = {
  canUse: DashboardModuleAccess;
  consumptionData: DashboardConsumptionItem[];
  investments: Investment[];
  investmentPayouts: DashboardInvestmentPayout[];
  showMetersConsumption?: boolean;
};

function consumptionIcon(name: string): { icon: LucideIcon; tone: IconPodTone; bar: string } {
  if (name.includes('Villany')) return { icon: Zap, tone: 'warning', bar: 'bg-[#E8890C]' };
  if (name.includes('Víz')) return { icon: Droplets, tone: 'info', bar: 'bg-[#2E7CD6]' };
  return { icon: Flame, tone: 'danger', bar: 'bg-[#DE3B4B]' };
}

export function DashboardSideColumn({
  canUse,
  consumptionData,
  investments,
  investmentPayouts,
  showMetersConsumption = true,
}: Props) {
  const totalUpcomingPayouts = investmentPayouts.reduce((sum, payout) => sum + payout.amount, 0);
  return (
    <div className="flex min-w-0 flex-col gap-4 max-sm:gap-3">
      {showMetersConsumption && canUse('meters') && consumptionData.length > 0 && (
        <DashboardCollapsiblePanel
          id="meters-consumption"
          defaultOpen
          title="Közműfogyasztás"
          summary={`${consumptionData.length} közmű`}
          description="Naptári hónapra felosztott értékek"
          icon={Gauge}
          action={
            <Link href="/meters" className="-my-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 px-2 text-xs font-bold text-[#125E9F] hover:underline">
              Részletek <ChevronRight size={11} />
            </Link>
          }
        >
          <div className="flex flex-col divide-y divide-[#D9E2EF]">
            {consumptionData.map((m) => {
              const itemIcon = consumptionIcon(m.name);
              const maxValue = Math.max(...consumptionData.map((c) => c.value ?? 0), 1);
              return (
                <div
                  key={m.id}
                  className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 max-sm:gap-2.5"
                >
                  <IconPod icon={itemIcon.icon} tone={itemIcon.tone} />
                  <div className="flex-1 min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                      <div className="min-w-0 flex-1 mr-2">
                        <span className="block truncate text-sm font-bold text-[#13233B]">{m.name}</span>
                        {(m.location || m.isPartial || m.isEstimated) && (
                          <span className="block truncate text-xs text-[#5A6B84]">
                            {[
                              m.location,
                              m.isProvisional
                                ? `előzetes AI-becslés (${m.coveredDays}/${m.daysInMonth} nap)`
                                : m.isPartial
                                  ? `részleges (${m.coveredDays}/${m.daysInMonth} nap)`
                                  : m.isEstimated
                                    ? 'AI-minta alapján felosztva'
                                    : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#13233B]">
                        {m.value === null
                          ? '—'
                          : `${m.isPartial || m.isEstimated ? '~' : ''}${formatNumber(m.value)}`}
                        {m.value !== null && (
                          <span className="ml-0.5 text-xs font-normal text-[#5A6B84]">
                            {m.unit === 'm3' ? 'm³' : m.unit}
                          </span>
                        )}
                      </span>
                    </div>
                    <ProgressBar value={m.value ?? 0} max={maxValue} size="md" barClassName={itemIcon.bar} />
                  </div>
                </div>
              );
            })}
          </div>
        </DashboardCollapsiblePanel>
      )}

      {canUse('savings') && (
        <DashboardCollapsiblePanel
          id="investment-payouts"
          defaultOpen
          title="Állampapír kifizetések"
          summary={formatHUF(totalUpcomingPayouts)}
          description="Soron következő kamatok"
          icon={PiggyBank}
          tone="success"
        >
          {investments.length === 0 ? (
            <EmptyState
              icon={PiggyBank}
              title="Nincs aktív állampapír"
              action={
                <Link href="/budget" className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-xs font-bold text-[#125E9F] hover:underline">
                  Befektetések <ChevronRight size={11} aria-hidden />
                </Link>
              }
            />
          ) : investmentPayouts.length === 0 ? (
            <EmptyState icon={Calendar} title="Nincs ütemezett kifizetés" description="Nem ismert következő kamatkifizetési dátum." />
          ) : (
            <ul className="flex flex-col divide-y divide-[#D9E2EF]">
              {investmentPayouts.slice(0, 4).map((p, idx) => (
                <li key={idx} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 max-sm:gap-2.5">
                  <IconPod icon={Landmark} tone="success" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-[#13233B]">{p.invName}</span>
                    <span className="block truncate text-[13px] text-[#5A6B84]">
                      {p.owner} · {p.label}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#177A4C]">+{formatHUF(p.amount)}</span>
                    <StatusPill status="success">
                      {p.date ? p.date.replace(/-/g, '.') : 'Lejáratkor'}
                    </StatusPill>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DashboardCollapsiblePanel>
      )}
    </div>
  );
}
