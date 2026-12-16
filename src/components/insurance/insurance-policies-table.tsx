'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EntityCell, ProgressBar, StatusPill } from '@/components/design';
import { AttachmentDocumentsCell } from '@/components/attachments/attachment-documents-cell';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { canUseFeature } from '@/helpers/check-access';
import { useAuthStore } from '@/stores/useAuthStore';
import {
  insuranceCalculations,
  effectiveAnnualPremium,
  isPolicyEffectivelyActive,
  policyStatusLabel,
} from '@/calculations/insurance';
import { paymentFrequencyLabel } from '@/helpers/insurance-budget';
import {
  computePolicyCoverage,
  type InsurancePolicyWithCoverage,
} from '@/calculations/insurance-coverage';
import { coverageBarClass, policyPresentation } from './insurance-presentation';
import type { InsurancePolicy } from '@/types/insurance';

type InsurancePoliciesTableProps = {
  policies: InsurancePolicyWithCoverage[];
  isReader?: boolean;
  onEdit: (policy: InsurancePolicy) => void;
  onViewDocuments: (policy: InsurancePolicy) => void;
  onDelete: (policy: InsurancePolicy) => void;
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  return value.replace(/-/g, '.');
}

export function InsurancePoliciesTable({
  policies,
  isReader,
  onEdit,
  onViewDocuments,
  onDelete,
}: InsurancePoliciesTableProps) {
  const user = useAuthStore((s) => s.user);
  const attachmentsEnabled =
    isPlatformFeatureEnabled(user, 'enable_attachments') && canUseFeature(user, 'attachments');

  if (policies.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-8 text-center">
        Még nincs szerződés. Add hozzá az elsőt a fenti gombbal.
      </p>
    );
  }

  return (
    <div className="min-w-0 lg:overflow-x-auto">
      <table className="responsive-plain-table w-full text-sm border-collapse lg:min-w-[760px]">
        <thead>
          <tr className="border-b border-[#D9E2EF] text-left text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">
            <th className="py-2 px-2 font-medium">Név</th>
            <th className="py-2 px-2 font-medium">Biztosító</th>
            <th className="py-2 px-2 font-medium">Gyakoriság</th>
            <th className="py-2 px-2 font-medium text-right">Díj / érték</th>
            <th className="py-2 px-2 font-medium">Megújítás</th>
            <th className="py-2 px-2 font-medium">Fedezet vége</th>
            <th className="py-2 px-2 font-medium w-32">Fedezettség</th>
            <th className="py-2 px-2 font-medium">Állapot</th>
            <th className="py-2 px-2 font-medium text-center">Dokumentum</th>
            <th className="py-2 px-2 font-medium w-24" />
          </tr>
        </thead>
        <tbody>
          {policies.map((p) => {
            const coverage = computePolicyCoverage(p);
            return (
            <tr key={p.id} className="border-b border-[#D9E2EF] hover:bg-[#E3EEF9]/50">
              <td className="py-2.5 px-2">
                <EntityCell
                  icon={policyPresentation(p).icon}
                  tone={policyPresentation(p).tone}
                  title={p.name}
                />
              </td>
              <td className="py-2.5 px-2 text-muted-foreground">{p.insurer || '—'}</td>
              <td className="py-2.5 px-2 text-muted-foreground text-xs">
                {p.premiumFree
                  ? 'Díjmentes'
                  : p.policyKind === 'life_investment' && p.fundValue
                    ? 'Alapérték'
                    : paymentFrequencyLabel(p.paymentFrequency)}
              </td>
              <td className="whitespace-nowrap py-2.5 px-2 text-right tabular-nums">
                {p.premiumFree
                  ? p.fundValue != null
                    ? insuranceCalculations.formatPremium(p.fundValue, p.currency)
                    : '—'
                  : insuranceCalculations.formatPremium(
                      p.paymentAmount > 0 ? p.paymentAmount : effectiveAnnualPremium(p),
                      p.currency,
                    )}
              </td>
              <td className="whitespace-nowrap py-2.5 px-2 tabular-nums">{formatDate(p.renewalDate)}</td>
              <td className="whitespace-nowrap py-2.5 px-2 tabular-nums">{formatDate(p.coveredUntil)}</td>
              <td className="py-2.5 px-2">
                {coverage.coverageAmount !== null && coverage.replacementValue !== null ? (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-bold tabular-nums text-[#13233B]">
                      {coverage.coveragePercent}%
                    </span>
                    <ProgressBar
                      value={coverage.coverageAmount}
                      max={coverage.replacementValue}
                      size="md"
                      barClassName={coverageBarClass(coverage.coveragePercent ?? 0)}
                    />
                  </div>
                ) : (
                  <StatusPill status="neutral" size="xs">
                    Adat hiányzik
                  </StatusPill>
                )}
              </td>
              <td className="py-2.5 px-2">
                <StatusPill
                  status={
                    isPolicyEffectivelyActive(p)
                      ? 'success'
                      : policyStatusLabel(p) === 'Lejárt'
                        ? 'warning'
                        : 'neutral'
                  }
                  size="xs"
                >
                  {policyStatusLabel(p)}
                </StatusPill>
              </td>
              <td className="py-2.5 px-2 text-center [&_button]:inline-flex [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:items-center [&_button]:justify-center">
                <AttachmentDocumentsCell
                  count={p.attachmentCount}
                  enabled={attachmentsEnabled}
                  onOpen={() => onViewDocuments(p)}
                />
              </td>
              <td className="py-2.5 px-2">
                {!isReader ? (
                  <div className="flex justify-end gap-1">
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => onEdit(p)} aria-label={`${p.name} szerkesztése`} title="Szerkesztés">
                      <Pencil size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`${p.name} törlése`}
                      title="Törlés"
                      onClick={() => onDelete(p)}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                ) : null}
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
