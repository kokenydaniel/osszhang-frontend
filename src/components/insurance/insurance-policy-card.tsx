'use client';

import { useState } from 'react';
import { Calendar, Pencil, Clock, CheckCircle2, Trash2 } from 'lucide-react';
import { useSessionOpen } from './insurance-disclosure';
import { Button } from '@/components/ui/button';
import { IconPod, ProgressBar, StatusPill, SummaryHeader } from '@/components/design';
import {
  insuranceCalculations,
  isPolicyEffectivelyActive,
  policyStatusLabel,
} from '@/calculations/insurance';
import {
  computePolicyCoverage,
  type InsurancePolicyWithCoverage,
} from '@/calculations/insurance-coverage';
import { coverageBarClass, policyPresentation } from './insurance-presentation';
import { paymentFrequencyLabel } from '@/helpers/insurance-budget';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { canUseFeature } from '@/helpers/check-access';
import { useAuthStore } from '@/stores/useAuthStore';
import { InsurancePolicyAttachments } from './insurance-policy-attachments';

type InsurancePolicyCardProps = {
  policy: InsurancePolicyWithCoverage;
  canEdit?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onAttachmentCountChange?: (policyId: number, count: number) => void;
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  return value.replace(/-/g, '.');
}

function formatYearMonth(ym: string): string {
  const [y, m] = ym.split('-');
  return `${y}.${m}`;
}

function newestFirstPaidPeriods(paidBudgetPeriods: string[]): string[] {
  return [...paidBudgetPeriods].sort((a, b) => b.localeCompare(a));
}

export function InsurancePolicyCard({
  policy,
  canEdit,
  onEdit,
  onDelete,
  onAttachmentCountChange,
}: InsurancePolicyCardProps) {
  const user = useAuthStore((s) => s.user);
  const p = policy;
  const annual = insuranceCalculations.effectiveAnnualPremium(p);
  const active = isPolicyEffectivelyActive(p);
  const attachmentsEnabled =
    isPlatformFeatureEnabled(user, 'enable_attachments') && canUseFeature(user, 'attachments');
  const [docsOpen, setDocsOpen] = useState(false);
  const [open, toggleOpen] = useSessionOpen(`policy-${p.id}`);

  const hasPaidHistory = p.budgetSyncEnabled && !p.premiumFree && p.paidBudgetPeriods?.length > 0;
  const paidPeriods = hasPaidHistory ? newestFirstPaidPeriods(p.paidBudgetPeriods) : [];
  const coverage = computePolicyCoverage(p);

  const contractStartLabel =
    p.budgetStartYear && p.budgetStartMonth
      ? `${p.budgetStartYear}.${String(p.budgetStartMonth).padStart(2, '0')}`
      : null;

  return (
    <article
      className={`relative flex flex-col rounded-[10px] border border-[#D9E2EF] p-[22px] max-sm:rounded-none max-sm:border-0 max-sm:border-b max-sm:px-1 max-sm:py-2.5 ${
        active ? 'bg-white' : 'bg-[#F2F5F9] opacity-90'
      }`}
    >
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-label={`${p.name} részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
        className="-m-1 flex min-h-11 w-[calc(100%+0.5rem)] min-w-0 items-center rounded-[8px] p-1 text-left hover:bg-[#EEF4FB]"
      >
        <SummaryHeader
          icon={<IconPod icon={policyPresentation(p).icon} tone={policyPresentation(p).tone} />}
          title={p.name}
          titleClassName="text-base text-[#13233B] max-sm:text-[15px]"
          className="max-sm:flex-row max-sm:items-center max-sm:gap-x-2 max-sm:[&>span:nth-child(2)]:shrink-0 max-sm:[&>span:nth-child(2)]:pl-0"
          subtitle={
            open ? (
              <span className="block break-normal text-sm text-[#5A6B84] [overflow-wrap:normal] hyphens-none">
                {p.insurer || '—'}
              </span>
            ) : (
              <span className="hidden break-normal text-xs tabular-nums text-[#5A6B84] [overflow-wrap:normal] hyphens-none max-sm:block">
                {[
                  p.insurer || null,
                  policyStatusLabel(p) === 'Lejárt' && p.coveredUntil
                    ? `fedezet vége: ${formatDate(p.coveredUntil)}`
                    : p.renewalDate
                      ? `megújítás: ${formatDate(p.renewalDate)}`
                      : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </span>
            )
          }
          pills={
            <span className={policyStatusLabel(p) === 'Aktív' ? 'max-sm:hidden' : undefined}>
              <StatusPill
                status={active ? 'success' : policyStatusLabel(p) === 'Lejárt' ? 'warning' : 'neutral'}
              >
                {policyStatusLabel(p)}
              </StatusPill>
            </span>
          }
          amount={
            <b className="text-[15px] text-[#13233B]">
              {p.premiumFree ? (
                'Díjmentes'
              ) : (
                <>
                  {insuranceCalculations.formatPremium(annual, p.currency)}
                  <span className="text-xs font-semibold text-[#5A6B84]"> / év</span>
                </>
              )}
            </b>
          }
          open={open}
          chevronSize={16}
        />
      </button>

      {open ? (
        <>
          <div className="mb-3 mt-2 flex flex-wrap gap-1.5">
            {p.premiumFree ? (
              <StatusPill status="info" size="xs">
                Díjmentes
              </StatusPill>
            ) : null}
            {p.policyKind === 'life_investment' ? (
              <StatusPill status="primary" size="xs">
                Élet / alap
              </StatusPill>
            ) : null}
          </div>
      <dl className="mb-3 grid grid-cols-1 gap-x-3 gap-y-2 text-sm min-[420px]:grid-cols-2">
        {p.policyKind === 'life_investment' && p.fundValue != null && p.fundValue > 0 ? (
          <div className="min-[420px]:col-span-2">
            <dt className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
              Befektetési érték
            </dt>
            <dd className="whitespace-nowrap font-semibold tabular-nums text-primary">
              {insuranceCalculations.formatPremium(p.fundValue, p.currency)}
            </dd>
          </div>
        ) : null}
        {!p.premiumFree ? (
          <>
            <div className="max-sm:hidden">
              <dt className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">Éves díj</dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums">
                {insuranceCalculations.formatPremium(annual, p.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">
                {paymentFrequencyLabel(p.paymentFrequency)} díj
              </dt>
              <dd className="whitespace-nowrap font-semibold tabular-nums text-muted-foreground">
                {insuranceCalculations.formatPremium(p.paymentAmount, p.currency)}
              </dd>
            </div>
          </>
        ) : (
          <div className="text-xs text-muted-foreground min-[420px]:col-span-2">Nincs fizetendő díj</div>
        )}
      </dl>

      {coverage.coverageAmount !== null && coverage.replacementValue !== null ? (
        <div className="mb-3">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[13px]">
            <span className="text-[#5A6B84]">Fedezet / pótlási érték</span>
            <span className="font-bold tabular-nums text-[#13233B]">
              {coverage.coveragePercent}%
            </span>
          </div>
          <ProgressBar
            value={coverage.coverageAmount}
            max={coverage.replacementValue}
            size="md"
            barClassName={coverageBarClass(coverage.coveragePercent ?? 0)}
          />
          <p className="mt-1 text-[13px] tabular-nums text-[#5A6B84] [overflow-wrap:anywhere]">
            {insuranceCalculations.formatPremium(coverage.coverageAmount, p.currency)} /{' '}
            {insuranceCalculations.formatPremium(coverage.replacementValue, p.currency)}
            {coverage.gapHuf !== null && coverage.gapHuf > 0
              ? ` · rés: ${insuranceCalculations.formatPremium(coverage.gapHuf, 'HUF')}`
              : ''}
          </p>
        </div>
      ) : null}

      <div className="border-t border-[#D9E2EF] pt-2.5 mb-2.5 space-y-1.5">
        <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84] mb-1.5">
          Szerződés érvényessége
        </p>
        <div className="flex flex-col gap-1 text-xs">
          {contractStartLabel ? (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar size={11} className="shrink-0 text-[#125E9F]" />
              <span>
                Kezdete: <strong className="text-foreground">{contractStartLabel}</strong>
              </span>
            </div>
          ) : null}
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Clock size={11} className="shrink-0 text-[#9A5F04]" />
            <span>
              Fedezet vége:{' '}
              <strong className={p.coveredUntil && p.coveredUntil < new Date().toISOString().slice(0, 10) ? 'text-[#B42332]' : 'text-foreground'}>
                {formatDate(p.coveredUntil)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Calendar size={11} className="shrink-0 text-[#177A4C]" />
            <span>
              Következő megújítás: <strong className="text-foreground">{formatDate(p.renewalDate)}</strong>
            </span>
          </div>
        </div>
      </div>

      {hasPaidHistory ? (
        <div className="border-t border-[#D9E2EF] pt-2.5 mb-2.5">
          <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
            Befizetések ({p.paidBudgetPeriods.length} db)
          </p>
          <div className="flex flex-wrap gap-1">
            {paidPeriods.map((ym) => (
              <span
                key={ym}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#E7F6EE] px-2 py-0.5 text-xs font-bold tabular-nums text-[#177A4C]"
                title={`${formatYearMonth(ym)} — ${insuranceCalculations.formatPremium(p.paymentAmount, p.currency)}`}
              >
                <CheckCircle2 size={9} />
                {formatYearMonth(ym)}
              </span>
            ))}
          </div>
          <p className="text-[0.65rem] text-muted-foreground/70 mt-1">
            {paymentFrequencyLabel(p.paymentFrequency)} · {insuranceCalculations.formatPremium(p.paymentAmount, p.currency)} / alkalom
          </p>
        </div>
      ) : p.budgetSyncEnabled && !p.premiumFree ? (
        <p className="text-[13px] text-[#125E9F] mb-2">
          Költségvetésben szinkron ({paymentFrequencyLabel(p.paymentFrequency)}) — még nincs rögzített befizetés
        </p>
      ) : null}

      {p.notes ? (
        <p className="text-[13px] text-[#5A6B84] leading-relaxed border-t border-[#D9E2EF] pt-3 mb-3">
          {p.notes}
        </p>
      ) : null}

      {attachmentsEnabled ? (
        <details
          className="border-t border-[#D9E2EF] pt-3 mb-2 group"
          open={docsOpen}
          onToggle={(e) => setDocsOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>
              Dokumentumok
              <span className="tabular-nums text-foreground/80"> ({p.attachmentCount})</span>
            </span>
            <span className="text-[0.65rem] text-primary group-open:hidden">Megnyitás</span>
            <span className="text-[0.65rem] text-primary hidden group-open:inline">Bezárás</span>
          </summary>
          <div className="pt-3">
            {docsOpen ? (
              <InsurancePolicyAttachments
                policyId={p.id}
                canEdit={!!canEdit}
                onCountChange={(count) => onAttachmentCountChange?.(p.id, count)}
              />
            ) : null}
          </div>
        </details>
      ) : null}

      {canEdit && (onEdit || onDelete) ? (
        <div className="mt-auto flex flex-wrap gap-2 border-t border-[#D9E2EF] pt-3">
          {onEdit ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 flex-1 gap-1.5 text-xs"
              onClick={onEdit}
              aria-label={`${p.name} szerkesztése`}
            >
              <Pencil size={13} />
              Szerkesztés
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 flex-1 gap-1.5 text-xs text-[#B42332] hover:bg-[#FDEBEC] hover:text-[#B42332] sm:flex-none"
              onClick={onDelete}
              aria-label={`${p.name} törlése`}
            >
              <Trash2 size={13} />
              Törlés
            </Button>
          ) : null}
        </div>
      ) : null}
        </>
      ) : null}
    </article>
  );
}
