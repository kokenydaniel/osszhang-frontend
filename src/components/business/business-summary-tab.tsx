'use client';

import classNames from 'classnames';
import { formatCompactThousands, formatHUF } from '@/utils';
import { HELP } from '@/config/help';
import { SectionPanel, StatusPill } from '@/components/design';
import { Button } from '@/components/ui/button';
import { BusinessChannelPanel } from './business-channel-panel';
import { TierGatedAiPanel } from '@/components/subscription/TierGatedAiPanel';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, Legend } from 'recharts';
import { aiFeatureLabel } from '@/config/ai-features';
import { RefreshCw, Cpu, BarChart3 } from 'lucide-react';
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
    <div className="flex flex-col gap-4">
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
        <SectionPanel
          title={aiTitle}
          description="Személyre szabott növekedési stratégia"
          icon={Cpu}
          tone="primary"
          action={
            <Button variant="ghost" size="xs" onClick={requestAiAdvice} disabled={isAiLoading}>
              <RefreshCw size={11} className={classNames(isAiLoading && 'animate-spin')} />
              {isAiLoading ? 'Elemzés…' : 'Új elemzés'}
            </Button>
          }
        >
          <p className="text-sm leading-relaxed text-[#211D33]">
            {isAiLoading
              ? 'Az adatok elemzése és a stratégia generálása folyamatban…'
              : realAiAdvice || aiAdvice}
          </p>
          <p className="mt-2 text-xs text-[#6E6A82]">{HELP.business.aiStrategist}</p>
        </SectionPanel>
      </TierGatedAiPanel>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <SectionPanel
            title={`Havi cashflow · ${selectedYear}`}
            description="Bevétel és kintlévőség havi bontásban"
            icon={BarChart3}
            tone="primary"
            badge={<StatusPill status="primary">{formatHUF(totalYTD)}</StatusPill>}
          >
            <div className="min-w-0" role="img" aria-label={`Havi cashflow diagram ${selectedYear}: bevétel és kintlévőség hónaponként`}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData} margin={{ top: 10, right: 4, left: 0, bottom: 0 }} barCategoryGap="18%">
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E6E3F2" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={8} tick={{ fill: '#6E6A82', fontSize: 11 }} />
                  <YAxis width={44} axisLine={false} tickLine={false} tickFormatter={formatCompactThousands} tick={{ fill: '#6E6A82', fontSize: 11 }} />
                  <Tooltip
                    cursor={{ fill: '#EFEDFD' }}
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="rounded-[10px] border border-[#E6E3F2] bg-white px-3 py-2">
                            <p className="text-[0.65rem] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                              {label} havi mérleg
                            </p>
                            {payload.map((p, i) => {
                                const meta = cashflowBarMeta(p.dataKey, p.name);
                                return (
                                  <div key={`${String(p.dataKey ?? i)}-${i}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
                                    <span className="text-foreground/70">{meta.label}</span>
                                    <span
                                      className={classNames(
                                        'whitespace-nowrap font-semibold tabular-nums',
                                        meta.isBevetel ? 'text-[#5748D6]' : 'text-[#DE3B4B]',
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
                  <Legend verticalAlign="top" align="left" wrapperStyle={{ paddingBottom: 12, fontSize: 12 }} />
                  <Bar dataKey="bevetel" fill="#6D5DF6" name="Bevétel" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="kintlevoseg" fill="#DE3B4B" name="Kintlévőség" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>
        </div>

        <BusinessChannelPanel
          title="Csatorna megoszlás"
          description={`${selectedYear} év · rendelésösszeg szerint`}
          channels={channelData}
          total={pieTotal}
          emptyText="Még nincs rendelési adat."
          className="h-full"
        />
      </div>
    </div>
  );
}
