'use client';

import type { LucideIcon } from 'lucide-react';
import {
  Bot,
  Building2,
  Check,
  Coins,
  Droplets,
  Gauge,
  HandCoins,
  LayoutGrid,
  MapPinned,
  Paperclip,
  PiggyBank,
  Shield,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  Wallet,
  Wand2,
} from 'lucide-react';
import classNames from 'classnames';
import { StatusPill } from '@/components/design';
import { TierBadge } from '@/components/subscription/TierBadge';
import {
  PRODUCT_UPDATE_KIND_LABELS,
  productUpdateModuleTier,
} from '@/helpers/product-update-helpers';
import config from '@/config/config';
import type { ProductUpdate } from '@/types/admin';

const HERO_ICONS: Record<string, LucideIcon> = {
  Wallet,
  PiggyBank,
  TrendingDown,
  Droplets,
  Gauge,
  ShoppingBag,
  Coins,
  Shield,
  Building2,
  HandCoins,
  MapPinned,
  Sparkles,
  Bot,
  Paperclip,
  LayoutGrid,
  Wand2,
};

type ProductUpdatePreviewData = {
  title: string;
  subtitle?: string | null;
  body: string;
  bullets?: string[];
  location_hint?: string | null;
  kind?: ProductUpdate['kind'];
  module_id?: string | null;
  hero_icon?: string | null;
};

type ProductUpdatePreviewProps = {
  update: ProductUpdatePreviewData;
  className?: string;
  compact?: boolean;

  embedded?: boolean;
};

export function resolveProductUpdateHeroIcon(heroIcon: string | null | undefined, moduleId: string | null | undefined) {
  if (heroIcon && HERO_ICONS[heroIcon]) return HERO_ICONS[heroIcon];
  if (moduleId === 'budget') return Wallet;
  if (moduleId === 'savings') return PiggyBank;
  if (moduleId === 'debts') return TrendingDown;
  if (moduleId === 'utilities') return Droplets;
  if (moduleId === 'meters') return Gauge;
  if (moduleId === 'business') return ShoppingBag;
  if (moduleId === 'pocket_money') return Coins;
  if (moduleId === 'insurance') return Shield;
  if (moduleId === 'rental') return Building2;
  if (moduleId === 'receivables') return HandCoins;
  if (moduleId === 'travel_planner') return MapPinned;
  return Sparkles;
}

export function ProductUpdatePreview({
  update,
  className,
  compact = false,
  embedded = false,
}: ProductUpdatePreviewProps) {
  const Icon = resolveProductUpdateHeroIcon(update.hero_icon, update.module_id);
  const kindLabel = PRODUCT_UPDATE_KIND_LABELS[update.kind ?? 'general'] ?? PRODUCT_UPDATE_KIND_LABELS.general;
  const moduleTier = update.module_id ? productUpdateModuleTier(update.module_id) : null;
  const moduleLabel =
    update.module_id && config.modules.labels[update.module_id as keyof typeof config.modules.labels]
      ? config.modules.labels[update.module_id as keyof typeof config.modules.labels]
      : null;

  return (
    <div
      className={classNames(
        embedded ? 'bg-white' : 'overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white',
        className,
      )}
    >
      <div className="relative overflow-hidden border-b border-[#E6E3F2] bg-[#FAF9FF] px-[22px] py-[22px] max-sm:px-4">
        <div className="relative flex flex-col gap-4 pr-10 sm:flex-row sm:items-start sm:gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD] text-[#6D5DF6]">
            <Icon size={compact ? 24 : 30} strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status="info" size="xs">
                {kindLabel}
              </StatusPill>
              {moduleLabel ? (
                <StatusPill status="neutral" size="xs">
                  {moduleLabel}
                </StatusPill>
              ) : null}
              {moduleTier ? <TierBadge tier={moduleTier} /> : null}
            </div>
            <div>
              <h3
                id={embedded ? 'product-update-title' : undefined}
                className={classNames(
                  'font-bold tracking-tight text-[#211D33]',
                  compact ? 'text-base' : 'text-lg leading-tight',
                )}
              >
                {update.title}
              </h3>
              {update.subtitle?.trim() ? (
                <p className={classNames('text-[#6E6A82] mt-1.5', compact ? 'text-sm' : 'text-sm leading-relaxed')}>
                  {update.subtitle.trim()}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className={classNames('space-y-4', compact ? 'p-4' : 'p-[22px] max-sm:p-4')}>
        <p className={classNames('text-[#211D33] leading-relaxed', compact ? 'text-sm' : 'text-sm')}>
          {update.body}
        </p>

        {update.bullets?.length ? (
          <div className={classNames('grid gap-2.5', !compact && 'sm:grid-cols-1')}>
            {update.bullets.map((bullet) => (
              <div
                key={bullet}
                className="flex items-start gap-3 rounded-[10px] border border-[#E6E3F2] bg-white px-4 py-3"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E7F6EE] text-[#177A4C]">
                  <Check size={13} strokeWidth={3} />
                </span>
                <span className={classNames('text-[#211D33] leading-relaxed', compact ? 'text-sm' : 'text-sm')}>
                  {bullet}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {update.location_hint?.trim() ? (
          <div className="rounded-[10px] border border-[#E6E3F2] bg-[#E8F1FC]/60 px-4 py-3.5">
            <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#1F5FA8]">
              Hol találod
            </p>
            <p className="text-sm text-[#211D33] mt-1.5 leading-relaxed">{update.location_hint.trim()}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
