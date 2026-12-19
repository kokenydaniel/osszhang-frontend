'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { HELP } from '@/config/help';
import {
  PageHeader,
  Section,
  AccentPanel,
  EmptyState,
  HeroCard,
  ModulePageSkeleton,
} from '@/components/design';
import { MapPin, Sparkles, PlusCircle, Gauge } from 'lucide-react';
import { useMetersPageData } from '@/hooks/useMetersPageData';
import { canEditHousehold } from '@/utils/household-role';
import { MeterPanel } from './meter-panel';
import { TierGatedAiPanel } from '@/components/subscription/TierGatedAiPanel';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import {
  MetersReadingModal,
  type MetersReadingModalTarget,
} from './meters-reading-modal';
import { MetersAiModal } from './meters-ai-modal';
import { MetersNewMeterModal } from './meters-new-meter-modal';
import type { Meter, MeterReading } from '@/types';

export function MetersPage({ embedded = false }: { embedded?: boolean } = {}) {
  const data = useMetersPageData();
  const { ConfirmDeleteModal } = data;

  const [newMeterOpen, setNewMeterOpen] = useState(false);
  const [readingModal, setReadingModal] = useState<MetersReadingModalTarget>(null);
  const [aiMeterId, setAiMeterId] = useState<number | null>(null);

  // Tárgyhavi rögzítettség a valódi leolvasásokból (a missingMeters csak az
  // emlékeztető nap után esedékes órákat tartalmazza, ezért nem ez az alap).
  const now = new Date();
  const recordedThisMonth = data.meters.filter((meter) =>
    meter.readings.some(
      (reading) => reading.year === now.getFullYear() && reading.month === now.getMonth() + 1,
    ),
  ).length;
  const awaitingReading = data.meters.length - recordedThisMonth;

  const openNewMeter = () => {
    if (!canEditHousehold(data.user)) return;
    setNewMeterOpen(true);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5 sm:gap-7">
      <PageHeader
        breadcrumbs={embedded ? undefined : [{ label: 'Rezsi és közművek' }, { label: 'Órák és leolvasások' }]}
        title={embedded ? 'Órák és leolvasások' : 'Rezsi és közművek'}
        description="Óraállások, fogyasztás és AI-alapú becslések."
        actions={
          !data.isReader ? (
            <Button
              size="sm"
              onClick={openNewMeter}
              disabled={data.pageLoading}
              aria-busy={data.pageLoading || undefined}
              aria-label={data.pageLoading ? 'Új közműóra (betöltés után elérhető)' : 'Új közműóra hozzáadása'}
              className="min-h-11 w-full disabled:opacity-70 sm:w-auto"
            >
              <PlusCircle size={13} aria-hidden /> Új közműóra
            </Button>
          ) : undefined
        }
      />

      {data.pageLoading ? (
        <div role="status" aria-label="Közműórák betöltése">
          <ModulePageSkeleton metrics={0} tableRows={4} />
          <span className="sr-only">Betöltés…</span>
        </div>
      ) : (
        <>
          {data.meters.length > 0 ? (
            <HeroCard
              label="Tárgyhavi leolvasás hiányzik"
              value={`${awaitingReading} közműóra`}
              icon={Gauge}
              className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:order-1 max-sm:[&>div]:hidden max-sm:[&_dl>div:nth-child(3)]:hidden [&_dd]:whitespace-nowrap"
              negative={awaitingReading > 0}
              hint={
                awaitingReading > 0
                  ? 'A tárgyhavi állás még nincs rögzítve ezekhez az órákhoz.'
                  : undefined
              }
              note={
                awaitingReading === 0
                  ? 'Minden közműórához megvan a tárgyhavi leolvasás.'
                  : undefined
              }
              stats={[
                { label: 'Összes közműóra', value: String(data.meters.length) },
                {
                  label: 'Tárgyhavi leolvasás megvan',
                  value: `${recordedThisMonth} / ${data.meters.length}`,
                  tone: awaitingReading === 0 ? 'success' : 'warning',
                },
                {
                  label: 'Helyszínek',
                  value: String(Object.keys(data.locationGroups).length),
                },
              ]}
            />
          ) : null}

          {data.missingMeters.length > 0 && (
            <AccentPanel
              tone="danger"
              icon={Gauge}
              title="Aktuális leolvasások esedékesek"
              className="max-sm:order-2 max-sm:p-3.5"
              description={`${data.missingMeters.length} közműórához hiányzik a tárgyhavi állás.`}
            >
              <ul className="flex flex-col">
                {data.missingMeters.map((m) => {
                  const meter = data.meters.find((item) => item.id === m.id);
                  return (
                    <li
                      key={m.id}
                      className="flex min-h-[56px] min-w-0 items-center gap-2 border-b border-[#D9E2EF] py-1.5 last:border-0"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#DE3B4B]" aria-hidden />
                      <a
                        href={`#meter-${m.id}`}
                        aria-label={`${m.name} közműórához ugrás`}
                        className="min-w-0 flex-1 rounded-[8px] text-sm text-foreground/80 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <b className="block truncate font-medium text-foreground">{m.name}</b>
                        <span className="block truncate text-xs text-[#5A6B84]">
                          {m.location || 'Nincs helyszín'} · leolvasás hiányzik
                        </span>
                      </a>
                      {!data.isReader && meter ? (
                        <Button
                          size="sm"
                          className="min-h-11 shrink-0 px-3"
                          onClick={() => setReadingModal({ mode: 'create', meter })}
                          aria-label={`${m.name}: tárgyhavi leolvasás rögzítése`}
                        >
                          Rögzítés
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </AccentPanel>
          )}

          {data.canLoadAnomalies && !!data.aiUtilityAnomalies?.anomalies?.length ? (
            <AccentPanel
              className="max-sm:order-4"
              tone="warning"
              icon={Sparkles}
              title="AI anomáliák ezen a hónapon"
              titleInfo={HELP.meters.aiAnomaly}
              description="A modell az alábbi szokatlan értékeket észlelte"
            >
              <ul>
                {data.aiUtilityAnomalies.anomalies.map((a) => (
                  <li key={`${a.meter_id}-${a.actual}`}>
                    <a
                      href={`#meter-${a.meter_id}`}
                      aria-label={`${a.meter_name} közműórához ugrás`}
                      className="flex min-h-11 items-center gap-2 rounded-[8px] px-2 text-foreground/80 underline-offset-2 hover:bg-muted/40 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E8890C] shrink-0" aria-hidden />
                      <span>
                        <b className="font-medium text-foreground">{a.meter_name}</b>: {a.reason}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </AccentPanel>
          ) : !data.canLoadAnomalies ? (
            <div className="max-sm:order-4">
            <TierGatedAiPanel
              featureLabel="AI anomáliafigyelés"
              icon={Sparkles}
              title="AI anomáliák ezen a hónapon"
              titleInfo={HELP.meters.aiAnomaly}
              description="A modell szokatlan fogyasztási értékeket keres"
              action={
                <TierGatedButton feature="ai" featureLabel="AI anomáliafigyelés" variant="ghost" size="xs" showBadge={false} className="min-h-11 w-full sm:w-auto">
                  Premium csomag
                </TierGatedButton>
              }
            >
              {null}
            </TierGatedAiPanel>
            </div>
          ) : null}

          {Object.keys(data.locationGroups).length === 0 ? (
            <EmptyState
              className="max-sm:order-3"
              icon={Gauge}
              title="Még nincs közműóra"
              description="Adj hozzá egy közműórát az óraállások és a fogyasztás követéséhez."
              action={
                !data.isReader ? (
                  <Button size="sm" onClick={openNewMeter} className="min-h-11 w-full sm:w-auto" aria-label="Új közműóra hozzáadása">
                    <PlusCircle size={13} aria-hidden /> Új közműóra
                  </Button>
                ) : undefined
              }
            />
          ) : (
            Object.keys(data.locationGroups).map((loc) => (
              <Section
                key={loc}
                className="max-sm:order-3"
                title={
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={12} className="text-primary" />
                    {loc}
                  </span>
                }
                description={`${data.locationGroups[loc].length} közműóra · hiányzó leolvasások elöl`}
              >
                <div className="grid grid-cols-1 items-start gap-4 max-sm:gap-3 xl:grid-cols-2">
                  {data.locationGroups[loc].map((meter) => (
                    <div
                      key={meter.id}
                      className={
                        meter.readings.some(
                          (reading) =>
                            reading.year === now.getFullYear() &&
                            reading.month === now.getMonth() + 1,
                        )
                          ? 'min-w-0 max-sm:order-2'
                          : 'min-w-0 max-sm:order-1'
                      }
                    >
                    <MeterPanel
                      meter={meter}
                      selectedYear={data.selectedYear}
                      isReader={data.isReader}
                      onQuickReadingSubmit={data.recordQuickReading}
                      onAiClick={setAiMeterId}
                      onEditReading={(m: Meter, r: MeterReading) =>
                        setReadingModal({ mode: 'edit', meter: m, reading: r })
                      }
                      onAddReading={(m: Meter) => setReadingModal({ mode: 'create', meter: m })}
                      onDeleteMeter={data.requestDeleteMeter}
                      onDeleteReading={data.requestDeleteReading}
                      onDeleteReadingsBulk={data.requestDeleteReadingsBulk}
                    />
                    </div>
                  ))}
                </div>
              </Section>
            ))
          )}
        </>
      )}

      <MetersReadingModal
        open={readingModal !== null}
        target={readingModal}
        meters={data.meters}
        onClose={() => setReadingModal(null)}
        onSave={async (meterId, values, editingId) => {
          try {
            await data.saveReading(meterId, values, editingId);
          } catch {
            throw new Error();
          }
        }}
      />

      <MetersAiModal
        open={aiMeterId !== null}
        meterId={aiMeterId ?? 0}
        initialYear={data.selectedYear}
        initialMonth={data.selectedMonth}
        onClose={() => setAiMeterId(null)}
        onEstimateMonth={async (year, month) => {
          if (aiMeterId === null) return;
          try {
            await data.estimateAiMonth(aiMeterId, year, month);
          } catch {
            throw new Error();
          }
        }}
        onFillAllGaps={async (meterId) => {
          try {
            await data.fillAllGaps(meterId);
          } catch {
            throw new Error();
          }
        }}
      />

      <MetersNewMeterModal
        open={newMeterOpen}
        metersSettings={data.metersSettings}
        onClose={() => setNewMeterOpen(false)}
        onCreate={data.createMeter}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
