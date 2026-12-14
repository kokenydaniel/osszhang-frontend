'use client';

import { Check, Sparkles, Star } from 'lucide-react';
import classNames from 'classnames';
import { Button } from '@/components/ui/button';
import { TierBadge } from '@/components/subscription/TierBadge';
import { BillingIntervalToggle } from '@/components/subscription/BillingIntervalToggle';
import { FREE_TIER_BULLETS, tierBenefitBullets } from '@/config/billing/tier-benefits';
import {
  formatPlanPrice,
  formatPlanPriceSubline,
  PAID_PLANS,
  type BillingInterval,
} from '@/config/billing/subscription-plans';
import { formatHUF } from '@/utils';
import type { SubscriptionTier } from '@/types';

interface SubscriptionPlanCardsProps {
  currentTier: SubscriptionTier;
  interval: BillingInterval;
  onIntervalChange: (interval: BillingInterval) => void;
  onSelectPlan: (priceId: string) => void;
  loadingPriceId?: string | null;
  showFreePlan?: boolean;
}

function planIcon(tier: 'pro' | 'premium') {
  if (tier === 'premium') {
    return <Star size={18} className="fill-current text-[#5748D6]" />;
  }
  return <Sparkles size={18} className="text-[#9A5F04]" />;
}

function tierRank(tier: SubscriptionTier): number {
  if (tier === 'premium') return 2;
  if (tier === 'pro') return 1;
  return 0;
}

export function SubscriptionPlanCards({
  currentTier,
  interval,
  onIntervalChange,
  onSelectPlan,
  loadingPriceId = null,
  showFreePlan = true,
}: SubscriptionPlanCardsProps) {
  const currentRank = tierRank(currentTier);

  return (
      <div className="space-y-6">
      <div className="space-y-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">Válassz csomagot</h3>
          <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
            Havi vagy éves számlázás — bármikor módosítható a Stripe ügyfélkapun. A Pro az ingyenes
            csomaghoz képest ad modulokat és privát kasszákat; a Premium a Pro-hoz képest AI-t és vállalkozás
            funkciókat.
          </p>
        </div>
        <BillingIntervalToggle value={interval} onChange={onIntervalChange} />
      </div>

      <div
        className={classNames(
          'grid grid-cols-1 gap-4',
          showFreePlan ? 'md:grid-cols-3' : 'md:grid-cols-2',
        )}
      >
        {showFreePlan && (
          <div
            className={classNames(
              'relative flex min-w-0 flex-col rounded-[10px] border p-4 sm:p-5',
              currentTier === 'free'
                ? 'border-[#6D5DF6] bg-[#FAF9FF] ring-1 ring-[#6D5DF6]'
                : 'border-[#E6E3F2] bg-white',
            )}
          >
            {currentTier === 'free' && (
              <span className="absolute -top-2.5 left-4 rounded-full bg-primary px-2.5 py-0.5 text-[0.65rem] font-semibold text-primary-foreground">
                Jelenlegi
              </span>
            )}
            <div className="mb-4">
              <h4 className="text-lg font-semibold text-foreground">Ingyenes</h4>
              <p className="mt-2 break-words text-3xl font-bold tracking-tight text-[#211D33] tabular-nums">
                {formatHUF(0)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">örökre ingyenes</p>
            </div>
            <ul className="flex-1 space-y-2 mb-5">
              {FREE_TIER_BULLETS.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm text-foreground">
                  <Check size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
                  {feature}
                </li>
              ))}
            </ul>
            <Button variant="outline" disabled className="w-full">
              {currentTier === 'free' ? 'Aktív csomag' : 'Alapcsomag'}
            </Button>
          </div>
        )}

        {PAID_PLANS.map((plan) => {
          const isCurrent = currentTier === plan.id;
          const isBelowCurrent = tierRank(plan.id) <= currentRank;
          const pricing = plan.pricing[interval];
          const subline = formatPlanPriceSubline(plan.id, interval);
          const isPremium = plan.id === 'premium';
          const planFeatures =
            plan.id === 'premium' && currentTier === 'pro'
              ? tierBenefitBullets('premium', { currentTier: 'pro' })
              : plan.features;

          return (
            <div
              key={plan.id}
              className={classNames(
                'relative flex min-w-0 flex-col rounded-[10px] border p-4 sm:p-5',
                plan.highlighted && !isPremium
                  ? 'border-[#F2DCAE] bg-[#FDF0DC]/60'
                  : isPremium
                    ? 'border-[#CFC9EC] bg-[#FAF9FF]'
                    : 'border-[#E6E3F2] bg-white',
                isCurrent && 'ring-1 ring-[#6D5DF6]',
              )}
            >
              {isCurrent && (
                <span className="absolute -top-2.5 left-4 rounded-full bg-primary px-2.5 py-0.5 text-[0.65rem] font-semibold text-primary-foreground">
                  Jelenlegi
                </span>
              )}
              {!isCurrent && plan.highlighted && currentTier === 'free' && (
                <span className="absolute -top-2.5 right-4 rounded-full bg-amber-500 px-2.5 py-0.5 text-[0.65rem] font-semibold text-white">
                  Népszerű
                </span>
              )}

              <div className="mb-4">
                <div className="flex flex-wrap items-center gap-2">
                  {planIcon(plan.id)}
                  <h4 className="text-lg font-semibold text-foreground">{plan.name}</h4>
                  <TierBadge tier={plan.id} />
                </div>
                <p className="mt-3 break-words text-3xl font-bold tracking-tight text-[#211D33] tabular-nums">
                  {formatPlanPrice(plan.id, interval)}
                </p>
                {subline ? (
                  <p className="mt-1 text-xs font-bold text-[#177A4C]">{subline}</p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">havonta számlázva</p>
                )}
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{plan.tagline}</p>
              </div>

              <ul className="flex-1 space-y-2 mb-5">
                {planFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-foreground">
                    <span
                      className={classNames(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                        isPremium ? 'bg-[#EFEDFD] text-[#5748D6]' : 'bg-[#FDF0DC] text-[#9A5F04]',
                      )}
                    >
                      <Check size={10} strokeWidth={3} />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>

              <Button
                type="button"
                variant={plan.highlighted && currentTier === 'free' ? 'default' : isPremium ? 'default' : 'outline'}
                size="lg"
                className={classNames(
                  'w-full min-h-11 h-auto whitespace-normal py-3 text-center leading-snug',
                  isPremium && !isCurrent && 'bg-[#6D5DF6] hover:bg-[#5748D6]',
                )}
                disabled={isCurrent || (isBelowCurrent && !isCurrent)}
                loading={loadingPriceId === pricing.priceId}
                onClick={() => onSelectPlan(pricing.priceId)}
              >
                {isCurrent
                  ? 'Aktív csomag'
                  : isBelowCurrent
                    ? 'Alacsonyabb csomag'
                    : `Előfizetés — ${plan.name}`}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
