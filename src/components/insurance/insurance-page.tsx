'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState, HeroCard, IconPod, PageHeader, MetricStrip, ModulePageSkeleton, SectionPanel, StatusPill } from '@/components/design';
import { PageCollapsibleSection } from '@/components/design/page-collapsible-section';
import { useInsuranceStore } from '@/stores/insuranceStore';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { useEnsureExchangeRates } from '@/hooks/useEnsureExchangeRates';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { insuranceClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { insuranceCalculations, isPolicyEffectivelyActive } from '@/calculations/insurance';
import { computeCoverageSummary } from '@/calculations/insurance-coverage';
import { formatHUF } from '@/utils';
import { resolveInsuranceSettings } from '@/settings/insurance';
import { isHouseholdReader, canEditHousehold } from '@/utils/household-role';
import { LoadableStatus } from '@/utils/loadable-status';
import type { InsurancePolicy } from '@/types/insurance';
import { InsuranceReminderBanner } from './insurance-reminder-banner';
import { InsurancePolicyCard } from './insurance-policy-card';
import { InsurancePoliciesTable } from './insurance-policies-table';
import { InsurancePolicyModal } from './insurance-policy-modal';
import { InsuranceDocumentsModal } from './insurance-documents-modal';
import { InsuranceCoveragePanel } from './insurance-coverage-panel';

type StatusFilter = 'all' | 'active' | 'inactive';

export function InsurancePage() {
  const user = useAuthStore((s) => s.user);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  useEnsureExchangeRates();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const policies = useInsuranceStore((s) => s.policies);
  const upcoming = useInsuranceStore((s) => s.upcoming);
  const status = useInsuranceStore((s) => s.status);

  const [modalPolicy, setModalPolicy] = useState<InsurancePolicy | 'create' | null>(null);
  const [documentsPolicy, setDocumentsPolicy] = useState<InsurancePolicy | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const settings = useMemo(() => resolveInsuranceSettings(user?.household), [user?.household]);
  const isReader = isHouseholdReader(user);
  const canEdit = canEditHousehold(user);

  useEffect(() => {
    void useInsuranceStore.getState().fetch();
  }, []);

  const filteredPolicies = useMemo(() => {
    if (statusFilter === 'active') return policies.filter((p) => isPolicyEffectivelyActive(p));
    if (statusFilter === 'inactive') return policies.filter((p) => !isPolicyEffectivelyActive(p));
    return policies;
  }, [policies, statusFilter]);

  const summary = useMemo(
    () => insuranceCalculations.buildSummary(policies, upcoming, exchangeRates),
    [policies, upcoming, exchangeRates],
  );

  const metrics = useMemo(
    () => insuranceCalculations.buildMetricStrip(summary, settings.default_currency),
    [summary, settings.default_currency],
  );

  const activePolicies = useMemo(
    () => policies.filter((policy) => isPolicyEffectivelyActive(policy)),
    [policies],
  );
  const coverage = useMemo(
    () => computeCoverageSummary(activePolicies, exchangeRates),
    [activePolicies, exchangeRates],
  );
  const coveragePercent =
    coverage.totalReplacementHuf > 0
      ? Math.round((coverage.totalCoverageHuf / coverage.totalReplacementHuf) * 100)
      : null;

  const handleSaved = useCallback(
    (_saved: InsurancePolicy, mode: 'create' | 'update') => {
      addNotification(mode === 'create' ? 'Szerződés létrehozva.' : 'Szerződés frissítve.', 'success');
    },
    [addNotification],
  );

  const handleDelete = useCallback(
    async (policy: InsurancePolicy) => {
      const res = await insuranceClient.delete(policy.id);
      if (!res || res[0] !== StatusCodes.Http200) {
        addNotification('A törlés nem sikerült.', 'error');
        return;
      }
      const deleted = res[1];
      useInsuranceStore.getState().markPolicyDeleted(deleted);
      addNotification(
        'Szerződés törölve. A múltbeli költségvetési díjak megmaradnak; a jövőbeli tételek eltűnnek.',
        'success',
      );
    },
    [addNotification],
  );

  const isInitialLoad = status === LoadableStatus.Loading && policies.length === 0;
  if (isInitialLoad) {
    return <ModulePageSkeleton />;
  }

  const modalPolicyEntity = modalPolicy && modalPolicy !== 'create' ? modalPolicy : null;

  return (
    <div className="flex flex-col gap-4 w-full max-w-[1320px] mx-auto">
      <PageHeader
        breadcrumbs={[{ label: 'Család' }, { label: 'Biztosítások' }]}
        title="Biztosítások"
        description="Fedezet ellenőrzése, nem csak a díj — lakás, autó, élet és egyéb szerződések, díjak, megújítások és kötvények egy helyen."
        actions={
          canEdit ? (
            <Button type="button" onClick={() => setModalPolicy('create')}>
              <Plus size={14} />
              Új szerződés
            </Button>
          ) : undefined
        }
      />

      {/* Design: hero grid 1.4fr/1fr — solid purple coverage hero + status card. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <HeroCard
          label="Biztosítási fedezet összesen"
          icon={ShieldCheck}
          value={
            coverage.enteredCoverageCount > 0 &&
            (coverage.fullyKnownCount > 0
              ? coverage.totalCoverageHuf
              : coverage.totalEnteredCoverageHuf) > 0
              ? formatHUF(
                  coverage.fullyKnownCount > 0
                    ? coverage.totalCoverageHuf
                    : coverage.totalEnteredCoverageHuf,
                )
              : '—'
          }
          hint={
            summary.activeCount === 0
              ? 'Nincs aktív szerződés — fedezetet aktív szerződésnél lehet rögzíteni.'
              : coverage.enteredCoverageCount === 0
                ? 'Fedezeti összeg még nincs rögzítve. Lent, a Fedezet panelben adhatod meg — addig nem találgatunk.'
                : coverage.fullyKnownCount > 0
                  ? `Ahol pótlási érték is rögzített (${coverage.fullyKnownCount} szerződés), a fedezet a pótlási értékhez képest.`
                  : 'Rögzített fedezeti összegek; pótlási érték nélkül a rés még nem számolható.'
          }
          stats={[
            {
              label: 'Fedezeti rés',
              value:
                coverage.fullyKnownCount > 0
                  ? formatHUF(coverage.totalGapHuf)
                  : 'nem számolható',
              hint:
                coverage.fullyKnownCount > 0
                  ? coverage.totalGapHuf > 0
                    ? 'kár esetén arányosan kevesebb térülhet'
                    : 'a rögzített adatok alapján nincs rés'
                  : 'pótlási érték rögzítésével számolható',
            },
            {
              label: 'Pótlási érték',
              value:
                coverage.fullyKnownCount > 0
                  ? formatHUF(coverage.totalReplacementHuf)
                  : '—',
              hint:
                coverage.missingData.length > 0
                  ? `${coverage.missingData.length} szerződésnél hiányzik adat`
                  : 'minden aktív szerződésnél rögzített',
            },
            {
              label: 'Fedezettség',
              value: coveragePercent !== null ? `${coveragePercent}%` : '—',
              hint:
                coverage.missingFxCurrencies.length > 0
                  ? `árfolyam nélkül kihagyva: ${coverage.missingFxCurrencies.join(', ')}`
                  : 'fedezet / pótlási érték',
            },
          ]}
        >
          {coveragePercent !== null ? (
            <>
              <div className="mb-1.5 mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/30">
                <i
                  className="block h-full rounded-full bg-white"
                  style={{ width: `${Math.min(100, coveragePercent)}%` }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-2.5 text-[13px]">
                <span>Jelenlegi fedezet: {formatHUF(coverage.totalCoverageHuf)}</span>
                <span>Pótlási érték: {formatHUF(coverage.totalReplacementHuf)}</span>
              </div>
            </>
          ) : null}
        </HeroCard>

        <section className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4">
          <div className="flex items-start gap-3">
            <IconPod icon={ShieldCheck} tone={coverage.totalGapHuf > 0 ? 'warning' : 'primary'} />
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold leading-tight text-[#211D33]">Fedezet állapota</h2>
              <p className="mt-1 text-[13px] text-[#6E6A82]">
                {summary.activeCount} aktív szerződésből {coverage.fullyKnownCount} számolható
                teljesen a rögzített adatok alapján.
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {coverage.underinsured.length > 0 ? (
              <StatusPill status="warning" size="xs">
                Fedezeti rés: {coverage.underinsured.length} szerződés
              </StatusPill>
            ) : null}
            {coverage.missingData.length > 0 ? (
              <StatusPill status="neutral" size="xs">
                Hiányzó adat: {coverage.missingData.length} szerződés
              </StatusPill>
            ) : null}
            {coverage.fullyKnownCount > 0 && coverage.totalGapHuf === 0 ? (
              <StatusPill status="success" size="xs">
                Nincs fedezeti rés
              </StatusPill>
            ) : null}
            {summary.activeCount === 0 ? (
              <StatusPill status="neutral" size="xs">
                Nincs aktív szerződés
              </StatusPill>
            ) : null}
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-[#6E6A82]">
            A fedezeti összeget és a pótlási értéket a Fedezet panelben adhatod meg
            szerződésenként; életbiztosításnál az éves jövedelemből a jövedelemszorzót is
            mutatjuk (irányérték: 5–10× éves jövedelem).
          </p>
        </section>
      </div>

      <InsuranceReminderBanner upcoming={upcoming} reminderDays={settings.reminder_days_before} />

      <MetricStrip
        items={metrics}
        columns={Math.min(5, Math.max(2, metrics.length)) as 2 | 3 | 4 | 5}
        variant="separated"
        gridClassName={
          metrics.length >= 5 ? 'grid-cols-2 lg:grid-cols-5' : 'grid-cols-2 lg:grid-cols-4'
        }
      />

      {/* Design: grid 1.65fr/1fr — contracts main, coverage sidebar. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <SectionPanel title="Szerződések" icon={ShieldCheck}>
          <div className="flex flex-wrap gap-2 mb-4">
            <FilterChip active={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
              Mind ({policies.length})
            </FilterChip>
            <FilterChip active={statusFilter === 'active'} onClick={() => setStatusFilter('active')}>
              Aktív ({summary.activeCount})
            </FilterChip>
            <FilterChip active={statusFilter === 'inactive'} onClick={() => setStatusFilter('inactive')}>
              Megszűnt ({summary.inactiveCount})
            </FilterChip>
          </div>

          {filteredPolicies.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title={policies.length === 0 ? 'Még nincs szerződés' : 'Nincs ilyen állapotú szerződés'}
              description={
                policies.length === 0
                  ? 'Add hozzá az elsőt a fenti „Új szerződés” gombbal.'
                  : 'Válassz másik szűrőt a szerződések megjelenítéséhez.'
              }
            />
          ) : (
            <>
              <div className="hidden md:grid grid-cols-1 xl:grid-cols-2 gap-4 mb-6">
                {filteredPolicies.map((p) => (
                  <InsurancePolicyCard
                    key={p.id}
                    policy={p}
                    canEdit={canEdit}
                    onEdit={canEdit ? () => setModalPolicy(p) : undefined}
                    onAttachmentCountChange={(policyId, count) => {
                      const current = useInsuranceStore.getState().policies.find((x) => x.id === policyId);
                      if (current) {
                        useInsuranceStore.getState().upsertPolicy({ ...current, attachmentCount: count });
                      }
                    }}
                  />
                ))}
              </div>
              <div className="md:hidden">
                <InsurancePoliciesTable
                  policies={filteredPolicies}
                  isReader={isReader}
                  onEdit={(p) => setModalPolicy(p)}
                  onViewDocuments={(p) => setDocumentsPolicy(p)}
                  onDelete={(p) =>
                    requestDelete({
                      title: 'Szerződés törlése',
                      message: `Biztosan törlöd: „${p.name}"?`,
                      onConfirm: () => handleDelete(p),
                    })
                  }
                />
              </div>
              <div className="hidden md:block mt-2">
                <PageCollapsibleSection title="Lista nézet">
                  <InsurancePoliciesTable
                    policies={filteredPolicies}
                    isReader={isReader}
                    onEdit={(p) => setModalPolicy(p)}
                    onViewDocuments={(p) => setDocumentsPolicy(p)}
                    onDelete={(p) =>
                      requestDelete({
                        title: 'Szerződés törlése',
                        message: `Biztosan törlöd: „${p.name}"?`,
                        onConfirm: () => handleDelete(p),
                      })
                    }
                  />
                </PageCollapsibleSection>
              </div>
            </>
          )}
        </SectionPanel>

        <InsuranceCoveragePanel
          policies={policies}
          exchangeRates={exchangeRates}
          canEdit={canEdit}
          onSaved={(saved) => {
            useInsuranceStore.getState().upsertPolicy(saved);
            addNotification('Fedezeti adatok mentve.', 'success');
          }}
        />
      </div>

      <InsurancePolicyModal
        open={modalPolicy !== null}
        policy={modalPolicyEntity}
        onClose={() => setModalPolicy(null)}
        onSaved={handleSaved}
      />

      <InsuranceDocumentsModal
        open={documentsPolicy !== null}
        policy={documentsPolicy}
        canEdit={canEdit}
        onClose={() => setDocumentsPolicy(null)}
        onCountChange={(policyId, count) => {
          const current = useInsuranceStore.getState().policies.find((x) => x.id === policyId);
          if (current) {
            useInsuranceStore.getState().upsertPolicy({ ...current, attachmentCount: count });
          }
          setDocumentsPolicy((p) => (p?.id === policyId ? { ...p, attachmentCount: count } : p));
        }}
      />

      <ConfirmDeleteModal />
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-11 rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap shrink-0 transition-colors sm:min-h-9 ${
        active
          ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
          : 'border-[#E6E3F2] bg-white text-[#6E6A82] hover:border-[#6D5DF6]/50 hover:text-[#211D33]'
      }`}
    >
      {children}
    </button>
  );
}
