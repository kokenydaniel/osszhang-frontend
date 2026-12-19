import Link from 'next/link';
import classNames from 'classnames';
import { formatHUF, formatNumber } from '@/utils';
import { IconPod, StatusPill, type IconPodTone } from '@/components/design';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { Zap, Droplets, Flame, ChevronRight, PiggyBank, Gauge, Landmark, type LucideIcon } from 'lucide-react';
import type { Investment } from '@/types';
import type { DashboardConsumptionItem, DashboardInvestmentPayout, DashboardModuleAccess } from '@/helpers/dashboard-types';

type Props = {
  canUse: DashboardModuleAccess;
  consumptionData: DashboardConsumptionItem[];
  investments: Investment[];
  investmentPayouts: DashboardInvestmentPayout[];
  showMetersConsumption?: boolean;
};

/** Icon by utility kind; colour carries no severity here. */
function consumptionIcon(name: string): { icon: LucideIcon; tone: IconPodTone } {
  if (name.includes('Villany')) return { icon: Zap, tone: 'info' };
  if (name.includes('Víz')) return { icon: Droplets, tone: 'info' };
  return { icon: Flame, tone: 'info' };
}

function yoyPill(percent: number): { label: string; className: string } {
  if (percent === 0) return { label: '≈ tavaly', className: 'bg-[#EEF2F7] text-[#5A6B84]' };
  const label = `${percent > 0 ? '+' : '−'}${Math.abs(percent)}% tavalyhoz`;
  // Less consumption is good news (green); more is neutral, not an alarm.
  return percent < 0
    ? { label, className: 'bg-[#E7F6EC] text-[#177A4C]' }
    : { label, className: 'bg-[#EEF2F7] text-[#5A6B84]' };
}

/**
 * Secondary cards (közműfogyasztás, állampapír) as grid items of the
 * page's auto-fit row — no empty half column. The állampapír card
 * only exists when there is a scheduled payout; an empty state does
 * not take dashboard space.
 */
export function DashboardSideColumn({
  canUse,
  consumptionData,
  investments,
  investmentPayouts,
  showMetersConsumption = true,
}: Props) {
  const totalUpcomingPayouts = investmentPayouts.reduce((sum, payout) => sum + payout.amount, 0);
  const showPayouts = canUse('savings') && investments.length > 0 && investmentPayouts.length > 0;
  return (
    <>
      {showMetersConsumption && canUse('meters') && consumptionData.length > 0 && (
        <DashboardCollapsiblePanel
          id="meters-consumption"
          defaultOpen
          collapseOnMobile
          className="h-full"
          title="Közműfogyasztás"
          summary={`${consumptionData.length} közmű`}
          description="Naptári hónapra felosztott értékek"
          icon={Gauge}
          action={
            <Link href="/rezsi-es-kozmuvek?view=meters" className="-my-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 px-2 text-[13px] font-bold text-[#125E9F] hover:underline">
              Mérőórák <ChevronRight size={13} aria-hidden />
            </Link>
          }
        >
          <div className="flex flex-col divide-y divide-[#D9E2EF]">
            {consumptionData.map((m) => {
              const itemIcon = consumptionIcon(m.name);
              const note = [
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
                .join(' · ');
              const pill = m.yoyPercent !== null && m.yoyPercent !== undefined ? yoyPill(m.yoyPercent) : null;
              return (
                <div
                  key={m.id}
                  className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0 max-sm:gap-2.5"
                >
                  <IconPod icon={itemIcon.icon} tone={itemIcon.tone} />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-[#13233B]">{m.name}</span>
                    {note ? (
                      <span className="block text-xs text-[#5A6B84]">{note}</span>
                    ) : null}
                  </div>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#13233B]">
                      {m.value === null
                        ? '—'
                        : `${m.isPartial || m.isEstimated ? '~' : ''}${formatNumber(m.value)}`}
                      {m.value !== null && (
                        <span className="ml-0.5 text-xs font-normal text-[#5A6B84]">
                          {m.unit === 'm3' ? 'm³' : m.unit}
                        </span>
                      )}
                    </span>
                    {pill ? (
                      <span
                        className={classNames(
                          'whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold',
                          pill.className,
                        )}
                      >
                        {pill.label}
                      </span>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
        </DashboardCollapsiblePanel>
      )}

      {showPayouts && (
        <DashboardCollapsiblePanel
          id="investment-payouts"
          defaultOpen
          collapseOnMobile
          className="h-full"
          title="Állampapír kifizetések"
          summary={formatHUF(totalUpcomingPayouts)}
          description="Soron következő kamatok"
          icon={PiggyBank}
          tone="success"
          action={
            <Link href="/savings" className="-my-2 inline-flex min-h-11 shrink-0 items-center gap-0.5 px-2 text-[13px] font-bold text-[#125E9F] hover:underline">
              Megtakarítások <ChevronRight size={13} aria-hidden />
            </Link>
          }
        >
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
        </DashboardCollapsiblePanel>
      )}
    </>
  );
}
