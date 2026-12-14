'use client';

import { PieChart } from 'lucide-react';
import { IconPod, InsightPanel, ProgressBar, StatusPill } from '@/components/design';
import { formatHUF } from '@/utils';
import type { BusinessChannelPoint } from '@/calculations/business';
import { channelVisual } from './business-channel-visual';
import { BusinessCollapsiblePanel } from './business-collapsible-panel';

interface BusinessChannelPanelProps {
  title: string;
  description: string;
  channels: BusinessChannelPoint[];
  /** Denominator for shares; defaults to the channel sum. */
  total?: number;
  emptyText: string;
  className?: string;
  /** Start collapsed behind a summary header (monthly sidebar). */
  collapsible?: boolean;
}

/**
 * Channel mix with a varied icon pod and share bar per channel.
 * Shared by the monthly sidebar and the annual summary tab.
 */
export function BusinessChannelPanel({
  title,
  description,
  channels,
  total,
  emptyText,
  className,
  collapsible = false,
}: BusinessChannelPanelProps) {
  const sorted = [...channels].sort((a, b) => b.value - a.value);
  const denominator = total ?? sorted.reduce((sum, channel) => sum + channel.value, 0);
  const badge =
    sorted.length > 0 ? (
      <StatusPill status="primary">{sorted.length} csatorna</StatusPill>
    ) : undefined;

  const panel = (
    <InsightPanel
      title={title}
      description={description}
      icon={PieChart}
      tone="info"
      className={collapsible ? undefined : className}
      badge={badge}
    >
      {sorted.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#6E6A82]">{emptyText}</p>
      ) : (
        <ul className="flex flex-col">
          {sorted.map((channel) => {
            const visual = channelVisual(channel.name);
            const share = denominator > 0 ? (channel.value / denominator) * 100 : 0;
            return (
              <li key={channel.name} className="border-b border-[#E6E3F2] py-2.5 last:border-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <IconPod icon={visual.icon} tone={visual.tone} />
                  <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#211D33]">
                    {channel.name}
                  </span>
                  <StatusPill status="neutral">
                    {share.toLocaleString('hu-HU', { maximumFractionDigits: 0 })}%
                  </StatusPill>
                  <span className="ml-auto shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-[#211D33]">
                    {formatHUF(channel.value)}
                  </span>
                </div>
                <ProgressBar value={channel.value} max={denominator} size="md" tone="primary" className="mt-2" />
              </li>
            );
          })}
        </ul>
      )}
    </InsightPanel>
  );

  if (!collapsible) return panel;

  return (
    <BusinessCollapsiblePanel
      id="channel-mix"
      title={title}
      description={description}
      icon={PieChart}
      badge={badge}
      summary={formatHUF(denominator)}
      className={className}
    >
      {panel}
    </BusinessCollapsiblePanel>
  );
}
