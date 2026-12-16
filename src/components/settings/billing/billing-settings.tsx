'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Check, CreditCard, Download, ExternalLink, FlaskConical, Lock, Sparkles, Star } from 'lucide-react';
import classNames from 'classnames';
import { Button } from '@/components/ui/button';
import { TierBadge } from '@/components/subscription/TierBadge';
import { SubscriptionPlanCards } from '@/components/subscription/SubscriptionPlanCards';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import { SettingsSectionHeading } from '@/components/settings/blocks/settings-section-heading';
import { subscriptionClient } from '@/lib/api-client';
import {
  BILLING_FEATURE_MATRIX,
  isBillingFeatureUnlocked,
  tierPlanLabel,
} from '@/config/billing/features';
import { InsightBanner, StatusBadge, StatusPill, type StatusBadgeKind } from '@/components/design';
import { SkeletonBlock } from '@/components/design/skeleton-primitives';
import { effectiveTier, isBetaMode } from '@/helpers/check-access';
import { sortByEntryDateDesc, toDayjs } from '@/utils/dates';
import { getAuthToken } from '@/helpers/auth-token';
import type { BillingInterval } from '@/config/billing/subscription-plans';
import { redirectToStripeCheckout, redirectToStripePortal } from '@/helpers/stripe-checkout';
import { consumeBillingCheckoutReturn } from '@/helpers/billing-checkout-return';
import { StatusCodes } from '@/types/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import type { UserProfile } from '@/types';
import type { BillingInvoice, BillingSummary } from '@/types/billing';
import { isMaintenanceModeResponse, redirectToMaintenanceIfNeeded } from '@/lib/api-client/response';
import { IMPERSONATION_MONEY_PLACEHOLDER, isImpersonationMoneyMasked } from '@/helpers/impersonation-money';

interface BillingSettingsProps {
  user: UserProfile | null;
}

function BillingLoadingSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-2" role="status" aria-busy="true" aria-label={label}>
      <SkeletonBlock className="h-4 w-2/3" />
      <SkeletonBlock className="h-4 w-1/2" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

function formatBillingDate(iso: string): string {
  return toDayjs(iso).format('YYYY. MMMM D.');
}

function formatCardExpiry(expMonth: number, expYear: number): string {
  if (!expMonth || !expYear) return '—';
  return `${String(expMonth).padStart(2, '0')}/${expYear}`;
}

function cardBrandLabel(brand: string): string {
  const normalized = brand.toLowerCase();
  if (normalized === 'visa') return 'Visa';
  if (normalized === 'mastercard') return 'Mastercard';
  if (normalized === 'amex') return 'American Express';
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

/** Számlastátusz a közös fizetési jelvényekre képezve; a felirat marad a szerveré. */
function invoiceStatusKind(status: BillingInvoice['status']): StatusBadgeKind | null {
  switch (status) {
    case 'paid':
      return 'paid';
    case 'open':
    case 'draft':
    case 'pending':
      return 'pending';
    case 'failed':
    case 'uncollectible':
      return 'overdue';
    default:
      return null;
  }
}

function InvoiceStatusBadge({ invoice }: { invoice: BillingInvoice }) {
  const kind = invoiceStatusKind(invoice.status);
  if (!kind) {
    return (
      <StatusPill status="neutral" size="xs" dot>
        {invoice.status_label}
      </StatusPill>
    );
  }
  return <StatusBadge kind={kind} label={invoice.status_label} />;
}

function maskBillingAmount(amount: string): string {
  if (!isImpersonationMoneyMasked()) return amount;
  return IMPERSONATION_MONEY_PLACEHOLDER;
}

function nextChargeLabel(billing: BillingSummary | null): string | null {
  if (billing?.subscription_status === 'canceled' || billing?.cancel_at_period_end) {
    return null;
  }
  const upcoming = billing?.upcoming_invoice;
  if (upcoming?.date && upcoming.amount) {
    return `Következő levonás: ${formatBillingDate(upcoming.date)} (${maskBillingAmount(upcoming.amount)})`;
  }
  if (billing?.next_billing_date && billing.billing_amount) {
    return `Következő levonás: ${formatBillingDate(billing.next_billing_date)} (${maskBillingAmount(billing.billing_amount)})`;
  }
  if (billing?.next_billing_date) {
    return `Következő levonás: ${formatBillingDate(billing.next_billing_date)}`;
  }
  return null;
}

async function downloadInvoiceFile(invoice: BillingInvoice): Promise<boolean> {
  if (invoice.pdf_url) {
    window.open(invoice.pdf_url, '_blank', 'noopener,noreferrer');
    return true;
  }

  if (!invoice.download_url) return false;

  const token = getAuthToken();
  const response = await fetch(invoice.download_url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) return false;

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `penzpilot-szamla-${invoice.id}.pdf`;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
  return true;
}

export function BillingSettings({ user }: BillingSettingsProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const { addNotification } = useNotificationStore();
  const checkoutReturnHandledRef = useRef(false);
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [loadingPriceId, setLoadingPriceId] = useState<string | null>(null);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('monthly');

  const betaMode = isBetaMode(user);
  const billingTier =
    billing?.billing_tier ??
    user?.billing_tier ??
    user?.household?.billing_tier ??
    user?.household?.subscription_tier ??
    'free';
  const accessTier =
    billing?.access_tier ??
    user?.household?.access_tier ??
    effectiveTier(user);
  const displayTier = accessTier;
  const tierGrant = billing?.tier_grant ?? user?.household?.tier_grant ?? null;
  const tierDiffersFromBilling = billingTier !== accessTier;
  const hasGrantBoost = tierDiffersFromBilling && tierGrant !== null;
  const isPaid = displayTier === 'pro' || displayTier === 'premium';
  const isCanceled = billing?.subscription_status === 'canceled' || Boolean(billing?.cancel_at_period_end);
  const isActiveSubscription = isPaid && !isCanceled;
  const accessEndDate = billing?.access_ends_at ?? billing?.next_billing_date;
  const nextCharge = nextChargeLabel(billing);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const res = await subscriptionClient.getBilling();
      if (res && isMaintenanceModeResponse(res[0], res[1])) {
        redirectToMaintenanceIfNeeded(res[0], res[1]);
        return;
      }
      if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
      setBilling(res[1] as BillingSummary);
    } catch (e) {
      addNotification('A számlázási adatok betöltése nem sikerült.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addNotification]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  useEffect(() => {
    const refreshFromPortal = () => {
      void loadBilling();
      void fetchMe();
    };

    window.addEventListener('focus', refreshFromPortal);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshFromPortal();
      }
    });

    return () => {
      window.removeEventListener('focus', refreshFromPortal);
    };
  }, [fetchMe, loadBilling]);

  useEffect(() => {
    const isSuccess = searchParams.get('success') === 'true';
    const isCanceled = searchParams.get('canceled') === 'true';

    if (!isSuccess && !isCanceled) return;
    if (checkoutReturnHandledRef.current) return;

    const clearReturnParams = () => {
      router.replace('/settings?tab=billing', { scroll: false });
    };

    checkoutReturnHandledRef.current = true;

    if (isSuccess) {
      if (consumeBillingCheckoutReturn('success')) {
        addNotification('Sikeres fizetés! Az előfizetésed hamarosan frissül.', 'success');
        void fetchMe();
        void loadBilling();
      }
      clearReturnParams();
      return;
    }

    if (isCanceled) {
      if (consumeBillingCheckoutReturn('canceled')) {
        addNotification('A fizetés megszakítva.', 'info');
      }
      clearReturnParams();
    }
  }, [addNotification, fetchMe, loadBilling, router, searchParams]);

  const handleCheckout = async (priceId: string) => {
    setActionLoading(true);
    setLoadingPriceId(priceId);
    try {
      await redirectToStripeCheckout(priceId);
    } catch {
      addNotification('A fizetés indítása nem sikerült.', 'error');
      setActionLoading(false);
      setLoadingPriceId(null);
    }
  };

  const handlePortal = async () => {
    setActionLoading(true);
    try {
      await redirectToStripePortal();
    } catch {
      addNotification('A számlázási portál megnyitása nem sikerült.', 'error');
      setActionLoading(false);
    }
  };

  const handleDownloadInvoice = async (invoice: BillingInvoice) => {
    try {
      const ok = await downloadInvoiceFile(invoice);
      if (!ok) {
        addNotification('Ehhez a számlához még nincs letölthető PDF.', 'info');
      }
    } catch {
      addNotification('A számla letöltése nem sikerült.', 'error');
    }
  };

  const planLabel = tierPlanLabel(displayTier);
  const paidPlanLabel = tierPlanLabel(billingTier);

  return (
    <>
      <SettingsSectionHeading
        title="Előfizetés és számlázás"
        description="Csomagod, fizetési módod és korábbi számláid — egy helyen."
      />

      {betaMode && (
        <InsightBanner tone="info" icon={FlaskConical} title="Béta mód aktív">
          A Stripe számlázás ki van kapcsolva. Minden Pro és Premium funkció szabadon használható fizetés nélkül.
        </InsightBanner>
      )}

      {!betaMode && tierDiffersFromBilling ? (
        <InsightBanner tone="info" icon={Sparkles} title="Kibővített hozzáférés">
          Jelenlegi hozzáférésed: <strong>{planLabel}</strong>. Fizetős előfizetésed (Stripe):{' '}
          <strong>{paidPlanLabel}</strong>.
          {tierGrant
            ? tierGrant.is_permanent
              ? ' Az admin által adott hozzáférés örökös — a számlázás a fizetős csomagod szerint marad.'
              : tierGrant.expires_at
                ? ` Az admin grant ${formatBillingDate(tierGrant.expires_at)}-ig érvényes, utána a fizetős csomagod (${paidPlanLabel}) marad.`
                : ' Az admin grant aktív — a számlázás a fizetős csomagod szerint marad.'
            : ' A funkciók a magasabb hozzáférési szint szerint érhetők el.'}
        </InsightBanner>
      ) : null}

      {isCanceled && !loading && !betaMode && (
        <div className="flex items-start gap-3 rounded-[10px] border border-[#F0D9AE] bg-[#FDF0DC] px-4 py-3" role="alert">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#9A5F04]" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#13233B]">Előfizetés lemondva</p>
            <p className="text-sm text-[#5A6B84] leading-relaxed">
              {accessEndDate ? (
                <>
                  A csomagod a periódus végéig aktív marad:{' '}
                  <span className="font-medium text-[#13233B]">{formatBillingDate(accessEndDate)}</span>.
                  Utána visszaváltasz az ingyenes csomagra.
                </>
              ) : (
                'Az előfizetésed lejárt. A Pro/Premium funkciók már nem érhetők el.'
              )}
            </p>
          </div>
        </div>
      )}

      {}
      <div
        className={classNames(
          'rounded-[10px] border bg-white p-[22px] max-sm:p-4',
          isCanceled
            ? 'border-[#F0D9AE]'
            : displayTier === 'premium'
            ? 'border-[#1673C4]/50'
            : displayTier === 'pro'
              ? 'border-[#F0D9AE]'
              : 'border-[#D9E2EF]',
        )}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {displayTier === 'premium' && <Star size={18} className="fill-current text-[#125E9F]" />}
            {displayTier === 'pro' && <Sparkles size={18} className="text-[#9A5F04]" />}
            <h3 className="text-[17px] font-bold text-[#13233B]">{planLabel}</h3>
            {displayTier === 'pro' && !isCanceled && <TierBadge tier="pro" />}
            {displayTier === 'premium' && !isCanceled && <TierBadge tier="premium" />}
            {isCanceled && (
              <span className="inline-flex items-center rounded-full bg-[#FDF0DC] px-[9px] py-[2px] text-xs font-bold text-[#9A5F04]">
                Lemondva
              </span>
            )}
          </div>

          {loading ? (
            <BillingLoadingSkeleton label="Előfizetés betöltése" />
          ) : displayTier === 'free' && billingTier === 'free' ? (
            <p className="text-sm text-[#5A6B84] leading-relaxed max-w-lg">
              Egy közös kassza és alap cashflow — ingyenesen, korlátozások nélkül az alapfunkciókra.
            </p>
          ) : displayTier === 'free' && billingTier !== 'free' ? (
            <p className="text-sm text-[#5A6B84] leading-relaxed max-w-lg">
              Fizetős előfizetésed: <span className="font-medium text-[#13233B]">{paidPlanLabel}</span>.
            </p>
          ) : tierDiffersFromBilling ? (
            <p className="text-sm text-[#5A6B84] leading-relaxed max-w-lg">
              Hozzáférés: <span className="font-medium text-[#13233B]">{planLabel}</span>
              {' · '}
              Fizetős csomag (számlázás): <span className="font-medium text-[#13233B]">{paidPlanLabel}</span>
            </p>
          ) : isCanceled ? (
            <p className="text-sm text-[#5A6B84]">
              {billing?.billing_amount ? maskBillingAmount(billing.billing_amount) : null}
              {accessEndDate ? ` · Hozzáférés eddig: ${formatBillingDate(accessEndDate)}` : ''}
            </p>
          ) : (
            <div className="space-y-1">
              {nextCharge && (
                <p className="text-sm text-[#13233B]">
                  <span className="font-medium">{nextCharge}</span>
                </p>
              )}
              {!nextCharge && billing?.billing_amount && (
                <p className="text-sm text-[#5A6B84]">{maskBillingAmount(billing.billing_amount)}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {billingTier !== 'premium' && !betaMode && (
        <div className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-4">
          <SubscriptionPlanCards
            currentTier={billingTier}
            interval={billingInterval}
            onIntervalChange={setBillingInterval}
            onSelectPlan={(priceId) => void handleCheckout(priceId)}
            loadingPriceId={loadingPriceId}
            showFreePlan={displayTier === 'free'}
          />
        </div>
      )}

      {}
      <SettingsBlock
        title="Mi van a csomagomban?"
        description="A jelenlegi előfizetési szinteddel elérhető funkciók."
        icon={Check}
        toneClassName="bg-[#E3EEF9] text-[#125E9F]"
      >
        <ul className="space-y-2.5">
          {BILLING_FEATURE_MATRIX.map((feature) => {
            const unlocked = isBillingFeatureUnlocked(accessTier, feature.minTier);
            return (
              <li
                key={feature.id}
                className={classNames(
                  'flex flex-wrap items-center justify-between gap-3 rounded-[10px] border px-4 py-3',
                  unlocked ? 'border-[#D9E2EF] bg-white' : 'border-[#D9E2EF]',
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {unlocked ? (
                    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E7F6EE] text-[#177A4C]">
                      <Check size={13} strokeWidth={2.5} />
                    </span>
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E3EEF9] text-[#5A6B84]">
                      <Lock size={12} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <span
                      className={classNames(
                        'text-sm block',
                        unlocked ? 'text-[#13233B] font-medium' : 'text-[#5A6B84]',
                      )}
                    >
                      {feature.label}
                    </span>
                    {!unlocked ? (
                      <span className="text-xs text-[#5A6B84] mt-0.5 block leading-relaxed">
                        {feature.upgradeHint}
                      </span>
                    ) : null}
                  </div>
                </div>
                {!unlocked && feature.minTier !== 'free' && (
                  <TierBadge tier={feature.minTier} />
                )}
              </li>
            );
          })}
        </ul>
      </SettingsBlock>

      {}
      {isPaid && !betaMode && (
        <SettingsBlock
          title="Fizetési mód"
          description="A regisztrált bankkártya adatai."
          icon={CreditCard}
          toneClassName="bg-[#E8F1FC] text-[#1F5FA8]"
          footer={
            <Button type="button" size="sm" variant="outline" loading={actionLoading} onClick={() => void handlePortal()}>
              <ExternalLink size={13} className="mr-1.5" />
              Kártya / Adatok módosítása
            </Button>
          }
        >
          {loading ? (
            <BillingLoadingSkeleton label="Fizetési mód betöltése" />
          ) : billing?.payment_method ? (
            <div
              className={classNames(
                'relative mx-auto flex aspect-[1.586/1] w-full max-w-[320px] flex-col justify-between overflow-hidden rounded-[10px] bg-[#1673C4] p-4 text-white sm:mx-0 sm:p-5',
              )}
            >
              <div className="relative flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-white/85">
                  {cardBrandLabel(billing.payment_method.brand)}
                </p>
                <CreditCard size={18} className="shrink-0 text-white/50" />
              </div>
              <p className="relative mt-auto font-mono text-base tracking-[0.15em] sm:text-lg sm:tracking-[0.2em]">
                •••• •••• •••• {billing.payment_method.last4}
              </p>
              <p className="relative mt-3 text-xs text-white/90">
                Lejár: {formatCardExpiry(billing.payment_method.exp_month, billing.payment_method.exp_year)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-[#5A6B84]">
              Még nincs mentett fizetési mód. A kártyaadatokat a Stripe fizetéskor rögzítjük.
            </p>
          )}
        </SettingsBlock>
      )}

      {}
      {isPaid && !betaMode && (
        <SettingsBlock
          title="Számlázási előzmények"
          description="Az utolsó 5 sikeres fizetésed és számlád."
          icon={Download}
          toneClassName="bg-[#E7F6EE] text-[#177A4C]"
        >
          {loading ? (
            <div className="py-2">
              <BillingLoadingSkeleton label="Számlázási előzmények betöltése" />
            </div>
          ) : !billing?.invoices.length ? (
            <p className="text-sm text-[#5A6B84] py-4 rounded-lg border border-dashed border-[#D9E2EF] px-4">
              Még nincs számlázási előzmény.
            </p>
          ) : (
            <div className="min-w-0 sm:overflow-x-auto">
              <table className="responsive-plain-table w-full text-sm sm:min-w-[520px]">
                <thead>
                  <tr className="border-b border-[#D9E2EF] text-left text-[0.65rem] font-semibold uppercase tracking-wider text-[#5A6B84]">
                    <th className="pb-2 pr-4 font-semibold">Dátum</th>
                    <th className="pb-2 pr-4 font-semibold">Csomag</th>
                    <th className="pb-2 pr-4 font-semibold">Összeg</th>
                    <th className="pb-2 pr-4 font-semibold">Státusz</th>
                    <th className="pb-2 font-semibold text-right">Számla</th>
                  </tr>
                </thead>
                <tbody>
                  {sortByEntryDateDesc(billing.invoices, (invoice) => invoice.date).map((invoice) => (
                    <tr key={invoice.id} className="border-b border-[#D9E2EF] last:border-0">
                      <td className="py-3 pr-4 text-[#13233B] whitespace-nowrap">
                        {formatBillingDate(invoice.date)}
                      </td>
                      <td className="py-3 pr-4 text-[#13233B]">{invoice.plan_label}</td>
                      <td className="whitespace-nowrap py-3 pr-4 font-medium tabular-nums text-[#13233B]">{maskBillingAmount(invoice.amount)}</td>
                      <td className="py-3 pr-4">
                        <InvoiceStatusBadge invoice={invoice} />
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
                          aria-label={`${formatBillingDate(invoice.date)} számla letöltése`}
                          onClick={() => void handleDownloadInvoice(invoice)}
                        >
                          <Download size={14} />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SettingsBlock>
      )}

      {isActiveSubscription && !betaMode && (
        <div className="flex justify-center pt-1 pb-2">
          <button
            type="button"
            className="min-h-11 px-4 text-sm text-[#5A6B84] hover:text-destructive transition-colors underline-offset-2 hover:underline disabled:opacity-50"
            disabled={actionLoading}
            onClick={() => void handlePortal()}
          >
            Előfizetés lemondása
          </button>
        </div>
      )}

      {displayTier === 'free' && !loading && !betaMode && (
        <p className="text-xs text-[#5A6B84] text-center rounded-lg border border-dashed border-[#D9E2EF] px-4 py-3">
          A fizetés Stripe Checkouton keresztül történik. Sikeres előfizetés után a háztartás csomagja automatikusan frissül.
        </p>
      )}
    </>
  );
}
