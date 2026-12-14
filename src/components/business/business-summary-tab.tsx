'use client';

import classNames from 'classnames';
import { formatCompactThousands, formatHUF } from '@/utils';
import { Button } from '@/components/ui/button';
import { HELP } from '@/config/help';
import { AccentPanel, InsightPanel, SectionPanel, SegmentedBar } from '@/components/design';
import { TierGatedAiPanel } from '@/components/subscription/TierGatedAiPanel';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, Legend } from 'recharts';
import { aiFeatureLabel } from '@/config/ai-features';
import { RefreshCw, Cpu, BarChart3, PieChart } from 'lucide-react';
import { BusinessAnnualTaxPanel } from '@/components/business/business-annual-tax-panel';
import type { BusinessSettings } from '@/settings/business';
import type { BusinessOrder } from '@/types/business';

export type BusinessSummaryTabProps = {
  businessName: string;
  selectedYear: number;
  realAiAdvice: string | null;
  isAiLoading: boolean;
  requestAiAdvice: () => void | Promise<void>;
  aiAdvice: string;
  chartData: Array<{ name: string; bevetel: number; kintlevoseg: number }>;
  channelData: Array<{ name: string; value: number }>;
  totalYTD: number;
  orders: BusinessOrder[];
  bizSettings: BusinessSettings;
  channelTotal?: number;
};

function cashflowBarKey(dataKey: unknown, name: unknown): string {
  if (typeof dataKey === 'string' || typeof dataKey === 'number') return String(dataKey);
  if (typeof name === 'string') return name;
  return '';
}

function cashflowBarMeta(dataKey: unknown, name: unknown) {
  const key = cashflowBarKey(dataKey, name);
  const isBevetel = key === 'bevetel' || key === 'Bevétel';
  return {
    label: isBevetel ? 'Bevétel' : 'Kintlévőség',
    isBevetel,
  };
}

export function BusinessSummaryTab({
  businessName,
  selectedYear,
  realAiAdvice,
  isAiLoading,
  requestAiAdvice,
  aiAdvice,
  chartData,
  channelData,
  totalYTD,
  orders,
  bizSettings,
  channelTotal,
}: BusinessSummaryTabProps) {
  const pieTotal = channelTotal ?? totalYTD;
  const aiTitle = `${businessName} — ${aiFeatureLabel('business_revenue_analysis')}`;

  return (
    <div className="flex flex-col gap-7">
      <BusinessAnnualTaxPanel
        selectedYear={selectedYear}
        orders={orders}
        bizSettings={bizSettings}
      />

      <TierGatedAiPanel
        featureLabel={aiFeatureLabel('business_revenue_analysis')}
        icon={Cpu}
        title={aiTitle}
        titleInfo={HELP.business.aiStrategist}
        description="Személyre szabott növekedési stratégia"
        glow
        action={
          <TierGatedButton
            feature="ai"
            featureLabel={aiFeatureLabel('business_revenue_analysis')}
            variant="ghost"
            size="xs"
            onClick={requestAiAdvice}
            disabled={isAiLoading}
          >
            <RefreshCw size={11} className={classNames(isAiLoading && 'animate-spin')} />
            {isAiLoading ? 'Elemzés…' : 'Új elemzés'}
          </TierGatedButton>
        }
      >
        <AccentPanel
          tone="ai"
          icon={Cpu}
          title={aiTitle}
          titleInfo={HELP.business.aiStrategist}
          description="Személyre szabott növekedési stratégia"
          glow
          action={
            <Button variant="ghost" size="xs" onClick={requestAiAdvice} disabled={isAiLoading}>
              <RefreshCw size={11} className={classNames(isAiLoading && 'animate-spin')} />
              {isAiLoading ? 'Elemzés…' : 'Új elemzés'}
            </Button>
          }
        >
          {isAiLoading ? 'Az adatok elemzése és a stratégia generálása folyamatban…' : realAiAdvice || aiAdvice}
        </AccentPanel>
      </TierGatedAiPanel>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3">
          <SectionPanel
            title={`Havi cashflow · ${selectedYear}`}
            description="Bevétel és kintlévőség havi bontásban"
            icon={BarChart3}
            tone="primary"
            noPadding
            className="shadow-soft"
          >
            <div className="p-4">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(0.92 0.004 250)" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: 'oklch(0.50 0.012 260)', fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tickFormatter={formatCompactThousands} tick={{ fill: 'oklch(0.50 0.012 260)', fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: 'oklch(0.965 0.005 250)' }}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="rounded-md bg-popover border border-border px-3 py-2 shadow-md">
                            <p className="text-[0.65rem] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                              {label} havi mérleg
                            </p>
                            {payload.map((p, i) => {
                                const meta = cashflowBarMeta(p.dataKey, p.name);
                                return (
                                  <div key={`${String(p.dataKey ?? i)}-${i}`} className="flex items-center justify-between gap-4 text-xs">
                                    <span className="text-foreground/70">{meta.label}</span>
                                    <span
                                      className={classNames(
                                        'font-semibold tabular-nums',
                                        meta.isBevetel ? 'text-primary' : 'text-rose-600',
                                      )}
                                    >
                                      {formatHUF(Number(p.value) || 0)}
                                    </span>
                                  </div>
                                );
                              })}
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend verticalAlign="top" align="right" wrapperStyle={{ paddingBottom: 12, fontSize: 11 }} />
                  <Bar dataKey="bevetel" fill="oklch(0.55 0.22 275)" name="Bevétel" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="kintlevoseg" fill="oklch(0.62 0.22 25)" name="Kintlévőség" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>
        </div>

        <div className="lg:col-span-2">
          <InsightPanel
            title="Csatorna megoszlás"
            description={`${selectedYear} év · súlyozva`}
            icon={PieChart}
            tone="info"
            className="shadow-soft h-full"
          >
            {channelData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Még nincs rendelési adat.</p>
            ) : (
              <SegmentedBar
                ariaLabel="Csatorna megoszlás"
                segments={[...channelData]
                  .sort((a, b) => b.value - a.value)
                  .map((c) => ({
                    label: c.name,
                    value: c.value,
                    valueLabel: formatHUF(c.value),
                    hint: `${pieTotal > 0 ? Math.round((c.value / pieTotal) * 100) : 0}%`,
                  }))}
              />
            )}
          </InsightPanel>
        </div>
      </div>
    </div>
  );
}
