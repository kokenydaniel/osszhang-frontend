'use client';

import classNames from 'classnames';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HELP } from '@/config/help';
import { formatHUF } from '@/utils';
import { lineItemOurShareHuf } from '@/calculations/travel-cost-adjustments';
import type { TravelCostLineItem, TravelCostLineItemStatus } from '@/types/travel';
import type { TravelCostSummary } from '@/calculations/travel-cost-adjustments';
import { Check, CheckCircle, Clock, Plus, Trash2, Wallet, X } from 'lucide-react';
import { IconPod, MetricStrip, StatusPill } from '@/components/design';
import { costCategoryVisual } from './travel-visual';

type TravelCostEditorProps = {
  lineItems: TravelCostLineItem[];
  summary: TravelCostSummary;
  onStatusChange: (id: string, status: TravelCostLineItemStatus) => void;
  onAmountChange: (id: string, amount: number) => void;
  onLabelChange: (id: string, label: string) => void;
  onSplitChange: (id: string, splitEnabled: boolean, splitBetween?: number) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
};

function parseAmountInput(value: string): number {
  const normalized = value.replace(/\s/g, '').replace(',', '.');
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseSplitBetween(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 2) return 2;
  return Math.min(parsed, 20);
}

export function TravelCostEditor({
  lineItems,
  summary,
  onStatusChange,
  onAmountChange,
  onLabelChange,
  onSplitChange,
  onRemove,
  onAdd,
}: TravelCostEditorProps) {
  return (
    <div className="space-y-3">
      <MetricStrip
        columns={4}
        variant="separated"
        gridClassName="grid-cols-1 sm:grid-cols-2 md:grid-cols-4"
        items={[
          {
            label: 'A mi költségünk',
            value: formatHUF(summary.totalTripHuf),
            hint: summary.hasSplitItems
              ? `Teljes költség: ${formatHUF(summary.totalFullHuf)}`
              : undefined,
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Kifizetve',
            value: formatHUF(summary.paidTotalHuf),
            icon: CheckCircle,
            tone: 'success',
          },
          {
            label: 'Hátralévő',
            value: formatHUF(summary.remainingToPayHuf),
            icon: Clock,
            tone: summary.remainingToPayHuf > 0 ? 'warning' : 'success',
          },
          {
            label: 'Kizárva',
            value: formatHUF(summary.excludedTotalHuf),
            hint: summary.excludedTotalHuf > 0 ? 'Nem számít bele' : 'Nincs kizárt tétel',
            icon: X,
            tone: 'default',
          },
        ]}
      />

      <p className="text-[13px] text-[#6E6A82]">{HELP.travel.costSplit}</p>

      <div className="min-w-0 lg:overflow-x-auto">
        <table className="responsive-plain-table w-full text-sm lg:min-w-[760px]">
          <thead>
            <tr className="border-b border-[#E6E3F2] text-left text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
              <th className="py-2 pr-3 font-medium">Tétel</th>
              <th className="py-2 pr-3 font-medium text-right">Teljes (Ft)</th>
              <th className="py-2 pr-3 font-medium">Megosztás</th>
              <th className="py-2 pr-3 font-medium text-right">A mi részünk</th>
              <th className="py-2 pr-3 font-medium text-center">Kifizetve</th>
              <th className="py-2 pr-3 font-medium text-center">Nem kell</th>
              <th className="py-2 font-medium text-right">Művelet</th>
            </tr>
          </thead>
          <tbody>
            {lineItems.map((item) => {
              const isExcluded = item.status === 'excluded';
              const isPaid = item.status === 'paid';
              const ourShare = lineItemOurShareHuf(item);

              return (
                <tr
                  key={item.id}
                  className={classNames(
                    'border-b border-[#E6E3F2] last:border-0',
                    isExcluded && 'opacity-50',
                  )}
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2.5">
                      <IconPod
                        icon={costCategoryVisual(item.category).icon}
                        tone={costCategoryVisual(item.category).tone}
                      />
                      <div className="min-w-0">
                        {item.source === 'custom' ? (
                          <Input
                            value={item.label}
                            onChange={(e) => onLabelChange(item.id, e.target.value)}
                            className="h-11 text-sm sm:h-8"
                          />
                        ) : (
                          <span className="font-bold text-[#211D33]">{item.label}</span>
                        )}
                        <div className="mt-1">
                          {isPaid ? (
                            <StatusPill status="success" size="xs" dot>
                              Kifizetve
                            </StatusPill>
                          ) : isExcluded ? (
                            <StatusPill status="neutral" size="xs">
                              Kizárva
                            </StatusPill>
                          ) : (
                            <StatusPill status="warning" size="xs" dot>
                              Tervezett
                            </StatusPill>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    <Input
                      inputMode="decimal"
                      value={String(Math.round(item.amount_huf))}
                      onChange={(e) => onAmountChange(item.id, parseAmountInput(e.target.value))}
                      className="ml-auto h-11 w-28 text-right text-sm tabular-nums sm:h-8"
                      disabled={isExcluded}
                    />
                  </td>
                  <td className="py-2.5 pr-3">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs sm:min-h-0">
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-[#6D5DF6]"
                        checked={Boolean(item.split_enabled)}
                        disabled={isExcluded}
                        onChange={(e) => onSplitChange(item.id, e.target.checked)}
                      />
                      <span className="text-muted-foreground">Megosztva</span>
                    </label>
                    {item.split_enabled ? (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>/</span>
                        <Input
                          inputMode="numeric"
                          value={String(item.split_between ?? 2)}
                          onChange={(e) => onSplitChange(item.id, true, parseSplitBetween(e.target.value))}
                          className="h-11 w-16 text-center text-sm tabular-nums sm:h-7 sm:w-14 sm:text-xs"
                          disabled={isExcluded}
                          aria-label="Hány fél között oszlik"
                        />
                        <span>fél</span>
                      </div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-right font-extrabold tabular-nums text-[#211D33]">
                    {formatHUF(ourShare)}
                  </td>
                  <td className="py-2.5 pr-3 text-center">
                    <Button
                      type="button"
                      size="icon"
                      variant={isPaid ? 'default' : 'outline'}
                      className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
                      disabled={isExcluded}
                      onClick={() => onStatusChange(item.id, isPaid ? 'planned' : 'paid')}
                      aria-label={isPaid ? `${item.label}: kifizetve visszavonása` : `${item.label}: kifizetve jelölés`}
                    >
                      <Check size={14} />
                    </Button>
                  </td>
                  <td className="py-2.5 pr-3 text-center">
                    <Button
                      type="button"
                      size="icon"
                      variant={isExcluded ? 'destructive' : 'outline'}
                      className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
                      onClick={() => onStatusChange(item.id, isExcluded ? 'planned' : 'excluded')}
                      aria-label={isExcluded ? `${item.label}: kizárás visszavonása` : `${item.label}: nem kell — kizárás`}
                    >
                      <X size={14} />
                    </Button>
                  </td>
                  <td className="py-2.5 text-right">
                    {item.source === 'custom' ? (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive sm:min-h-8 sm:min-w-8"
                        onClick={() => onRemove(item.id)}
                        aria-label={`${item.label} tétel törlése`}
                      >
                        <Trash2 size={14} />
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Button type="button" variant="outline" size="sm" className="min-h-11 w-full gap-2 px-4 sm:min-h-8 sm:w-auto" onClick={onAdd}>
        <Plus size={14} />
        Új tétel
      </Button>
    </div>
  );
}
