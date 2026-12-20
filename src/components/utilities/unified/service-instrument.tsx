'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Droplets,
  Flame,
  Gauge,
  Link2,
  Pencil,
  ReceiptText,
  Sun,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/design';
import { metersCalculations } from '@/calculations/meters';
import { utilitiesCalculations } from '@/calculations/utilities';
import { billShares, type SplitContext } from '@/calculations/utility-split';
import {
  buildAnnualUtilitySeries,
  latestBill,
  monthConsumptionLabel,
  readingStatus,
  quotaTone,
  sortBillsNewestFirst,
  splitReadingDigits,
  UTILITY_SERVICE_DEFAULT_UNITS,
  UTILITY_SERVICE_LABELS,
  type UtilityAssignmentSuggestion,
  type UtilityServiceGroup,
} from '@/calculations/utility-services';
import { compactUtilityPaidLabel, shortUtilityDate } from '@/components/utilities/bill-payment-label';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import type { Meter } from '@/types/meters';
import type { UtilityAgentServiceOverview, UtilityBill, UtilityService, UtilityServiceType } from '@/types/utilities';
import { NativeSelect } from '@/components/ui/native-select';
import { utilityVisual } from '@/components/utilities/utility-visual';

const SERVICE_ICONS: Record<UtilityServiceType, LucideIcon> = {
  gas: Flame,
  water: Droplets,
  electricity: Zap,
  solar: Sun,
  other: ReceiptText,
};

function formatQuantity(value: number | null | undefined, unit: string): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const text = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 1 }).format(value);
  return unit ? `${text} ${unit}` : text;
}

interface ServiceInstrumentProps {
  group: UtilityServiceGroup;
  agentService: UtilityAgentServiceOverview | null;
  selectedYear: number;
  selectedMonth: number;
  canEdit: boolean;
  splitEnabled: boolean;
  splitCtx: SplitContext;
  members: Array<{ id: number; first_name: string; last_name: string; role?: string }>;
  splitLabels: { householdSideLabel: string; partnerSideLabel: string };
  /** Stored reading-reminder day (0 = no schedule, never alarm). */
  readingReminderDay?: number;
  services: UtilityService[];
  assignmentSuggestion: UtilityAssignmentSuggestion | null;
  onAssignExisting: (serviceId: number) => Promise<boolean>;
  onAcceptSuggestion: () => void;
  onPhoto: () => void;
  onManualReading: (meter: Meter) => void;
  onEditService: () => void;
  onPayBill: (bill: UtilityBill) => void;
  onEditBill: (bill: UtilityBill) => void;
}

export function ServiceInstrument({
  group,
  agentService,
  selectedYear,
  selectedMonth,
  canEdit,
  splitEnabled,
  splitCtx,
  members,
  splitLabels,
  readingReminderDay = 0,
  services,
  assignmentSuggestion,
  onAssignExisting,
  onAcceptSuggestion,
  onPhoto,
  onManualReading,
  onEditService,
  onPayBill,
  onEditBill,
}: ServiceInstrumentProps) {
  const Icon = group.serviceType === 'other'
    ? utilityVisual(group.contractLabel).icon
    : SERVICE_ICONS[group.serviceType];
  const [assignServiceId, setAssignServiceId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const assignableServices = services.filter((service) => !/internet|wifi|szélessáv/i.test(service.name));
  const primaryMeter =
    group.meters.find((meter) => meter.meterRole === 'main') ?? group.meters[0] ?? null;
  const unit =
    group.service?.unit || primaryMeter?.unit || UTILITY_SERVICE_DEFAULT_UNITS[group.serviceType];
  const sortedReadings = primaryMeter
    ? metersCalculations.sortReadingsByDate(primaryMeter.readings)
    : [];
  const latestReading = [...sortedReadings].reverse().find((reading) => !reading.is_estimated)
    ?? sortedReadings.at(-1)
    ?? null;
  const previousReading = latestReading
    ? [...sortedReadings].reverse().find((reading) => reading.id !== latestReading.id && !reading.is_estimated) ?? null
    : null;
  const digits = splitReadingDigits(latestReading?.value);
  const monthly = primaryMeter
    ? metersCalculations.buildMonthlyConsumption(primaryMeter, selectedYear, selectedMonth)
    : null;
  const bill = latestBill(group.bills);
  const forecast = agentService?.forecast ?? null;
  const quota = agentService?.quota ?? null;
  const anomalies = agentService?.anomalies ?? [];

  const hasCurrentReading = sortedReadings.some(
    (reading) => reading.year === selectedYear && reading.month === selectedMonth && !reading.is_estimated,
  );
  const readingState = primaryMeter
    ? readingStatus({
        hasCurrentMonthReading: hasCurrentReading,
        reminderDay: readingReminderDay,
        todayDay: new Date().getDate(),
      })
    : 'recorded';
  const status = anomalies.length > 0
    ? { label: 'Figyelmet kér', tone: 'bg-[#F5A623]' }
    : readingState === 'due'
      ? { label: 'Leolvasás esedékes', tone: 'bg-[#F5A623]' }
      : readingState === 'stale'
        ? { label: 'Nincs friss leolvasás', tone: 'bg-[#8FB3D9]' }
        : { label: 'Rendben', tone: 'bg-[#55D69A]' };

  const consumptionValue = monthly?.consumption ?? (bill?.settlementMode === 'advance' ? null : bill?.consumptionQuantity ?? null);
  const shares = bill && splitEnabled ? billShares(bill, splitCtx) : [];
  const payerLabel = bill
? utilitiesCalculations.resolvePayerName(bill, members, splitLabels)
    : null;
  const paidLabel = bill ? compactUtilityPaidLabel(bill.dueDate, bill.paidDate) : null;
  const billPaid = bill != null && (bill.paidDate != null || bill.paidBy != null || bill.paidByUserId != null);
  const billOverdue = bill != null && !billPaid && bill.dueDate < new Date().toISOString().slice(0, 10);

  const solarMetrics = bill
    ? [
        { label: 'Vételezés', value: formatQuantity(bill.importQuantity, unit) },
        { label: 'Betáplálás', value: formatQuantity(bill.exportQuantity, unit) },
        { label: 'Termelés', value: formatQuantity(bill.productionQuantity, unit) },
        { label: 'Önfogyasztás', value: formatQuantity(bill.selfConsumptionQuantity, unit) },
      ]
    : [];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <article
        aria-label={`${group.label} műszerfelület`}
        className="min-w-0 overflow-hidden rounded-[16px] bg-[#0B3D6E] p-4 text-white sm:p-5"
      >
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-white/10" aria-hidden>
            <Icon size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[17px] font-extrabold leading-tight">
              {group.label}
            </h2>
            <p className="mt-0.5 text-[12.5px] leading-snug text-[#C8DCF1]">
              {[
                group.service?.propertyLabel,
                primaryMeter?.location,
                latestReading ? `utolsó leolvasás ${formatDate(latestReading.date)}` : null,
              ].filter(Boolean).join(' · ') || UTILITY_SERVICE_LABELS[group.serviceType]}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11.5px] font-bold">
            <i className={`h-[7px] w-[7px] rounded-full ${status.tone}`} aria-hidden />
            {status.label}
          </span>
          {canEdit ? (
            <button
              type="button"
              onClick={onEditService}
              aria-label={`${group.label} szolgáltatás és összekötés szerkesztése`}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-[11px] border border-white/20 bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Pencil size={16} aria-hidden />
            </button>
          ) : null}
        </div>

        {group.unlinked ? (
          <div className="mt-4 rounded-[13px] border border-white/20 bg-white/10 p-3.5">
            <p className="inline-flex items-center gap-2 text-sm font-bold">
              <Link2 size={16} aria-hidden /> Hozzárendelésre vár — külön számoljuk
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#C8DCF1]">
              {group.propertyLabel
                ? `Ingatlan: ${group.propertyLabel}. Szerződéshez még nincs kötve`
                : `Ez a ${group.meters.length > 0 ? 'óra' : 'számlacsoport'} még nincs ingatlanhoz és szerződéshez rendelve`}
              , ezért nem keverjük más ingatlan, szerződés vagy személy
              fogyasztásával és költségével. Előrejelzést sem számolunk rá, amíg jóvá nem hagyod
              a hozzárendelést. A tétel és az állás enélkül is megtalálható a Rezsi tételek
              és Közműórák fülön.
            </p>
            {assignmentSuggestion ? (
              <p className="mt-2 text-[13px] leading-relaxed text-[#E3EEF9]">
                Javasolt összekötés: <b>{assignmentSuggestion.label}</b>.{' '}
                {assignmentSuggestion.reason} Csak a jóváhagyásod után mentjük.
              </p>
            ) : null}
            {canEdit ? (
              <div className="mt-3 flex flex-col gap-2.5">
                {assignmentSuggestion ? (
                  <Button type="button" size="sm" variant="inverse" className="min-h-11" onClick={onAcceptSuggestion}>
                    <Link2 size={15} aria-hidden /> Javaslat ellenőrzése és jóváhagyása
                  </Button>
                ) : null}
                {assignableServices.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <NativeSelect
                      aria-label="Meglévő szerződés kiválasztása"
                      className="min-h-11 bg-white text-[#13233B]"
                      value={assignServiceId}
                      onChange={(event) => setAssignServiceId(event.target.value)}
                    >
                      <option value="">Meglévő szerződés kiválasztása…</option>
                      {assignableServices.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.propertyLabel ? `${service.propertyLabel} · ` : ''}{service.name}
                        </option>
                      ))}
                    </NativeSelect>
                    <Button
                      type="button"
                      size="sm"
                      variant="inverse"
                      className="min-h-11"
                      disabled={!assignServiceId || assigning}
                      onClick={() => {
                        setAssigning(true);
                        void onAssignExisting(Number(assignServiceId)).finally(() => setAssigning(false));
                      }}
                    >
                      Hozzárendelés jóváhagyása
                    </Button>
                  </div>
                ) : null}
                <Button type="button" size="sm" variant="inverse-outline" className="min-h-11" onClick={onEditService}>
                  <Link2 size={15} aria-hidden /> Új ingatlan / szerződés létrehozása ehhez
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="mb-2 mt-5 text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#B9D2EC]">
          {primaryMeter ? (group.serviceType === 'solar' ? 'Vételezési óraállás' : 'Aktuális óraállás') : 'Számla alapján'}
        </p>
        {latestReading ? (
          <>
            <div className="flex min-w-0 items-stretch gap-1.5" aria-label={`Óraállás: ${formatQuantity(latestReading.value, unit)}`}>
              {digits.integer.split('').map((digit, index) => (
                <span key={index} className="min-w-0 flex-1 rounded-[9px] bg-white py-2.5 text-center text-[26px] font-extrabold leading-none tabular-nums text-[#13233B] max-sm:text-[22px]">
                  {digit}
                </span>
              ))}
              {digits.decimals ? (
                <>
                  <span className="self-end pb-1 text-[24px] font-extrabold leading-none" aria-hidden>,</span>
                  <span className="min-w-0 flex-1 rounded-[9px] bg-[#DCECF9] py-2.5 text-center text-[26px] font-extrabold leading-none tabular-nums text-[#0B3D6E] max-sm:text-[22px]">
                    {digits.decimals}
                  </span>
                </>
              ) : null}
              {unit ? <span className="self-end pb-2 pl-1 text-[13px] font-bold text-[#C8DCF1]">{unit}</span> : null}
            </div>
            <div className="mt-2.5 flex min-w-0 flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-[#C8DCF1]">
              <span>{previousReading ? `Előző: ${formatQuantity(previousReading.value, unit)}` : 'Nincs előző leolvasás'}</span>
              <span>{latestReading.is_estimated ? 'AI-becsült állás' : latestReading.is_official ? 'Hivatalos leolvasás' : 'Saját leolvasás'}</span>
            </div>
          </>
        ) : (
          <p className="rounded-[13px] border border-white/20 bg-white/10 p-3.5 text-sm leading-relaxed text-[#E3EEF9]">
            {primaryMeter
              ? 'Ehhez az órához még nincs leolvasás. Rögzíts egyet kézzel, vagy tölts fel egy számlát.'
              : 'Ehhez a szerződéshez nincs óra kötve, és nem is kötelező. Számla alapján számolunk el; fogyasztást nem becsülünk másik szerződés órájából, hiányzó leolvasásért nem figyelmeztetünk.'}
          </p>
        )}

        {group.serviceType === 'solar' && solarMetrics.some((metric) => metric.value !== '—') ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {solarMetrics.map((metric) => (
              <div key={metric.label} className="min-w-0 rounded-[13px] border border-white/15 bg-white/10 p-3">
                <small className="block text-[11px] font-bold uppercase tracking-wide text-[#B9D2EC]">{metric.label}</small>
                <b className="mt-1 block truncate text-[17px] tabular-nums">{metric.value}</b>
              </div>
            ))}
            <p className="col-span-2 text-xs leading-relaxed text-[#C8DCF1]">
              Elszámolás:{' '}
              {{ actual: 'tényleges fogyasztás', advance: 'átalány / részszámla', annual_settlement: 'éves elszámolás', prepaid: 'előre fizetett', szaldo: 'szaldó', brutto: 'bruttó', other: 'egyéb' }[bill?.settlementMode || group.service?.settlementMode || ''] || 'nincs megadva'}
              {(bill?.settlementMode || group.service?.settlementMode) === 'szaldo'
                ? ' (szaldó: a vételezés és betáplálás különbözete számít)'
                : (bill?.settlementMode || group.service?.settlementMode) === 'brutto'
                  ? ' (bruttó: a vételezés és betáplálás külön árazódik)'
                  : ''}
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="min-w-0 rounded-[13px] border border-white/15 bg-white/10 p-3">
              <small className="block text-[11px] font-bold uppercase tracking-wide text-[#B9D2EC]">
                {monthConsumptionLabel(selectedYear, selectedMonth)}
              </small>
              <b className="mt-1 block truncate text-[17px] tabular-nums">{formatQuantity(consumptionValue, unit)}</b>
              <span className="mt-0.5 block text-xs leading-snug text-[#C8DCF1]">
                {monthly?.isPartial
                  ? `Részleges hónap: ${monthly.coveredDays}/${monthly.daysInMonth} nap lefedve`
                  : monthly?.isEstimated
                    ? 'Becsült eloszlással számolva'
                    : consumptionValue == null
                      ? bill?.advanceQuantity != null
                        ? `Átalánymennyiség: ${formatQuantity(bill.advanceQuantity, unit)} (nem leolvasás)`
                        : 'Még nincs elég adat'
                      : 'Naptári hónapra számolva'}
              </span>
            </div>
            <div className="min-w-0 rounded-[13px] border border-white/15 bg-white/10 p-3">
              <small className="block text-[11px] font-bold uppercase tracking-wide text-[#B9D2EC]">Következő számla</small>
              <b className="mt-1 block truncate text-[17px] tabular-nums">
                {forecast?.expectedAmount != null ? formatHUF(forecast.expectedAmount) : bill ? formatHUF(bill.total) : '—'}
              </b>
              <span className="mt-0.5 block text-xs leading-snug text-[#C8DCF1]">
                {forecast?.lowAmount != null && forecast?.highAmount != null
                  ? `Várható sáv: ${formatHUF(forecast.lowAmount)}–${formatHUF(forecast.highAmount)}`
                  : forecast
                    ? 'Még tanul: kevés összekötött számla van'
                    : bill
                      ? 'Legutóbbi rögzített számla'
                      : 'Nincs még számla'}
              </span>
            </div>
          </div>
        )}

        {quota && quota.limit != null && quota.limit > 0 ? (
          <div className="mt-4 rounded-[13px] border border-white/15 bg-white/10 p-3">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[12.5px]">
              <span className="text-[#C8DCF1]">Kedvezményes keret</span>
              <b className="tabular-nums">
                {formatQuantity(quota.used, quota.unit || unit)} / {formatQuantity(quota.limit, quota.unit || unit)}
                {' '}({Math.round(((quota.used ?? 0) / quota.limit) * 100)}%)
              </b>
            </div>
            <div
              className="mt-2 h-2 overflow-hidden rounded-full bg-white/20"
              role="progressbar"
              aria-valuenow={Math.min(100, Math.round(((quota.used ?? 0) / quota.limit) * 100))}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Kedvezményes keret ${Math.round(((quota.used ?? 0) / quota.limit) * 100)}%-a felhasználva`}
            >
              <i
                className={`block h-full rounded-full ${
                  quotaTone(quota.used ?? 0, quota.limit) === 'over'
                    ? 'bg-[#FF7A87]'
                    : quotaTone(quota.used ?? 0, quota.limit) === 'near'
                      ? 'bg-[#F5A623]'
                      : 'bg-[#55D69A]'
                }`}
                style={{ width: `${Math.min(100, ((quota.used ?? 0) / quota.limit) * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#C8DCF1]">
              {quotaTone(quota.used ?? 0, quota.limit) === 'over'
                ? `Túlléptük a keretet ${formatQuantity((quota.used ?? 0) - quota.limit, quota.unit || unit)} mennyiséggel.`
                : quota.exhaustionDate
                  ? `A jelenlegi ütemmel a keret várhatóan ${formatDate(quota.exhaustionDate)} körül fogy el.`
                  : `Még ${formatQuantity(quota.remaining, quota.unit || unit)} maradt a keretből.`}
            </p>
          </div>
        ) : null}

        {anomalies.length > 0 ? (
          <div className="mt-4 rounded-[13px] border border-[#F5A623]/50 bg-[#F5A623]/15 p-3.5" role="alert">
            <p className="inline-flex items-center gap-2 text-sm font-bold">
              <AlertTriangle size={16} aria-hidden /> Szokatlan érték
            </p>
            <ul className="mt-1 flex flex-col gap-1 text-[13px] leading-relaxed text-[#FDEBD2]">
              {anomalies.map((anomaly, index) => (
                <li key={String(anomaly.id ?? index)}>{anomaly.title ?? anomaly.summary ?? 'Ellenőrizd a legutóbbi leolvasást.'}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {canEdit ? (
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Button type="button" variant="inverse" className="min-h-11 font-bold" onClick={onPhoto}>
              <Camera size={16} aria-hidden /> Számla fotózása
            </Button>
            {primaryMeter ? (
              <Button
                type="button"
                variant="inverse-outline"
                className="min-h-11 font-bold"
                onClick={() => onManualReading(primaryMeter)}
              >
                <Gauge size={16} aria-hidden /> Kézi rögzítés
              </Button>
            ) : null}
          </div>
        ) : null}
      </article>

      <section aria-label="Számla és kifizetés" className="min-w-0 rounded-[16px] border border-[#D9E2EF] bg-white p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-[#E3EEF9] text-[#0B3D6E]" aria-hidden>
            <ReceiptText size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-[15px] font-bold text-[#13233B]">
              {bill ? bill.type : 'Számla és kifizetés'}
            </h3>
            <p className="mt-0.5 text-[12.5px] leading-snug text-[#5A6B84]">
              {bill?.periodStart && bill?.periodEnd
                ? `Időszak: ${formatDate(bill.periodStart)} – ${formatDate(bill.periodEnd)}`
                : bill
                  ? `Határidő: ${formatDate(bill.dueDate)}`
                  : 'Ehhez a szolgáltatáshoz még nincs számla rögzítve.'}
            </p>
            {bill ? (
              <p className="mt-1.5">
                {billPaid ? (
                  <StatusPill status="success"><CheckCircle2 size={11} aria-hidden /> Kész{paidLabel ? ` · ${paidLabel}` : ''}</StatusPill>
                ) : billOverdue ? (
                  <StatusPill status="danger"><AlertTriangle size={11} aria-hidden /> Lejárt · {shortUtilityDate(bill.dueDate)}</StatusPill>
                ) : (
                  <StatusPill status="warning">Fizetendő · {shortUtilityDate(bill.dueDate)}-ig</StatusPill>
                )}
              </p>
            ) : null}
          </div>
          {bill ? (
            <div className="shrink-0 text-right">
              <b className="block whitespace-nowrap text-[18px] tabular-nums text-[#13233B]">{formatHUF(bill.total)}</b>
              <span className="block text-[11.5px] text-[#5A6B84]">{billPaid ? 'kifizetett összeg' : 'fizetendő összeg'}</span>
            </div>
          ) : null}
        </div>

        {bill ? (
          <>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div className="min-w-0 rounded-[12px] border border-[#E8EEF6] bg-[#F7F9FC] p-3">
                <small className="block text-[11px] font-bold uppercase tracking-wide text-[#5A6B84]">Ki fizeti?</small>
                <b className="mt-1 block break-words text-[13.5px] leading-snug text-[#13233B]">{payerLabel ?? 'Még nincs rögzítve'}</b>
                <span className="mt-0.5 block text-xs leading-snug text-[#5A6B84]">
                  {billPaid ? 'A kifizetéssel rögzítve' : 'Kifizetéskor választható'}
                </span>
              </div>
              <div className="min-w-0 rounded-[12px] border border-[#E8EEF6] bg-[#F7F9FC] p-3">
                <small className="block text-[11px] font-bold uppercase tracking-wide text-[#5A6B84]">Mikor?</small>
                <b className="mt-1 block break-words text-[13.5px] leading-snug text-[#13233B]">
                  {bill.paidDate ? formatDate(bill.paidDate) : 'Még nincs kifizetve'}
                </b>
                <span className="mt-0.5 block text-xs leading-snug text-[#5A6B84]">Határidő: {formatDate(bill.dueDate)}</span>
              </div>
            </div>
            {shares.length > 0 ? (
              <div className="mt-3">
                <h4 className="text-[12px] font-extrabold uppercase tracking-wide text-[#5A6B84]">
                  Díj elosztása · {group.label}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#5A6B84]">
                  {bill.splitRule === 'shared'
                    ? bill.splitParticipants
                      ? 'Erre a számlára külön rögzített arány érvényes.'
                      : 'A tárolt alapértelmezett megosztási szabály érvényes.'
                    : 'Magánköltség: a teljes összeget a megnevezett résztvevő viseli.'}
                  {' '}A részek összege pontosan a számla végösszege.
                </p>
                <ul className="flex flex-col divide-y divide-[#E8EEF6]" aria-label="Megosztási részek">
                  {shares.map((share) => (
                    <li key={share.key} className="flex min-w-0 items-baseline justify-between gap-3 py-2 text-[13px]">
                      <span className="min-w-0 break-words leading-snug text-[#40596F]">
                        {share.name}
                        {share.isGroup
                          ? ` (${share.memberUserIds.map((id) => members.find((m) => m.id === id) ? `${members.find((m) => m.id === id)?.first_name ?? ''} ${members.find((m) => m.id === id)?.last_name ?? ''}`.trim() : 'Családtag').join(' + ')})`
                          : ''}{' '}
                        · {share.percent}%
                      </span>
                      <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                        {formatHUF(share.amount)}
                      </b>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="mt-2 text-xs leading-relaxed text-[#5A6B84]">
              Ugyanez a számlarekord jelenik meg a költségvetésben is — kifizetéskor nem készül
              belőle második tétel.
            </p>
            {canEdit ? (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <Button type="button" className="min-h-11 font-bold" onClick={() => onPayBill(bill)}>
                  <CheckCircle2 size={16} aria-hidden /> {billPaid ? 'Kifizetés módosítása' : 'Kifizettem'}
                </Button>
                <Button type="button" variant="outline" className="min-h-11 font-bold" onClick={() => onEditBill(bill)}>
                  <Pencil size={15} aria-hidden /> Számla szerkesztése
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

    </div>
  );
}

interface ServiceAnnualChartProps {
  group: UtilityServiceGroup;
  selectedYear: number;
  selectedMonth: number;
}

/** Full-width annual consumption/cost chart with bill history below it. */
export function ServiceAnnualChart({ group, selectedYear, selectedMonth }: ServiceAnnualChartProps) {
  const primaryMeter =
    group.meters.find((meter) => meter.meterRole === 'main') ?? group.meters[0] ?? null;
  const unit =
    group.service?.unit || primaryMeter?.unit || UTILITY_SERVICE_DEFAULT_UNITS[group.serviceType];
  const annual = useMemo(
    () => buildAnnualUtilitySeries(group.meters, group.bills, selectedYear),
    [group.bills, group.meters, selectedYear],
  );
  // Meterless services (e.g. other utilities) usually only have bill costs:
  // start on the mode that actually has data.
  const hasConsumption = annual.some((point) => point.consumption != null);
  const [chartMode, setChartMode] = useState<'consumption' | 'cost'>(() =>
    hasConsumption ? 'consumption' : 'cost',
  );
  const chartMax = Math.max(
    1,
    ...annual.map((point) => (chartMode === 'consumption' ? point.consumption ?? 0 : point.cost ?? 0)),
  );
  const annualTotal = annual.reduce(
    (sum, point) => sum + ((chartMode === 'consumption' ? point.consumption : point.cost) ?? 0),
    0,
  );
  const partialMonths = annual.filter((point) => point.partial).map((point) => point.label);
  const hasData = annual.some(
    (point) => (chartMode === 'consumption' ? point.consumption : point.cost) != null,
  );

  return (
      <section aria-label="Éves fogyasztás és költség" className="min-w-0 rounded-[16px] border border-[#D9E2EF] bg-white p-4 sm:p-5">
        <div className="flex min-w-0 flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] font-bold text-[#13233B]">{selectedYear} éves áttekintés</h3>
            <p className="mt-0.5 text-[12.5px] leading-snug text-[#5A6B84]">
              {chartMode === 'consumption'
                ? `Összesen ${formatQuantity(annualTotal, unit)} a rögzített hónapokban`
                : `Összesen ${formatHUF(annualTotal)} számla ebben az évben`}
            </p>
          </div>
          <div className="grid shrink-0 grid-cols-2 rounded-full border border-[#D9E2EF] bg-[#EEF4FB] p-1" role="group" aria-label="Grafikon váltó">
            {(hasConsumption ? (['consumption', 'cost'] as const) : (['cost'] as const)).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={chartMode === mode}
                onClick={() => setChartMode(mode)}
                className={`min-h-9 rounded-full px-3 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#125E9F]/50 ${
                  chartMode === mode ? 'bg-white text-[#0B3D6E] shadow-sm' : 'text-[#43546E]'
                }`}
              >
                {mode === 'consumption' ? 'Fogyasztás' : 'Költség'}
              </button>
            ))}
          </div>
        </div>

        {hasData ? (
      <>
      <div className="mt-4 grid h-[118px] grid-cols-12 items-end gap-1 border-b border-[#D9E2EF]" role="img" aria-label={`${selectedYear} havi ${chartMode === 'consumption' ? 'fogyasztás' : 'költség'} oszlopdiagram`}>
          {annual.map((point) => {
            const value = chartMode === 'consumption' ? point.consumption : point.cost;
            const height = value == null ? 0 : Math.max(4, Math.round((value / chartMax) * 88));
            return (
              <div key={point.month} className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5" title={`${point.label}: ${value == null ? 'nincs adat' : chartMode === 'consumption' ? formatQuantity(value, unit) : formatHUF(value)}${point.partial ? ' (részleges hónap)' : ''}${point.estimated ? ' (becsült)' : ''}`}>
                <i
                  aria-hidden
                  className={`block w-full max-w-[18px] rounded-t-[5px] ${
                    point.month === selectedMonth
                      ? 'bg-[#1673C4]'
                      : point.partial
                        ? 'bg-[repeating-linear-gradient(135deg,#1673C4_0_5px,#B9D2EC_5px_10px)]'
                        : 'bg-[#B9D2EC]'
                  }`}
                  style={{ height: `${height}px` }}
                />
                <span className="text-[9.5px] leading-none text-[#5A6B84]">{point.label}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2.5 text-xs leading-relaxed text-[#5A6B84]">
          {partialMonths.length > 0
            ? `Csíkozott oszlop = részleges hónap (${partialMonths.join(', ')}): a leolvasás nem fedte le a teljes naptári hónapot, ezért nem hasonlítható közvetlenül a teljes hónapokhoz.`
            : 'Minden hónap naptári hónapra számolva; részleges hónap csíkozva jelenne meg.'}
        </p>
      </>
      ) : (
        <p className="mt-4 rounded-[12px] bg-[#F7F9FC] p-3.5 text-[13px] leading-relaxed text-[#5A6B84]">
          Még nincs {chartMode === 'consumption' ? 'fogyasztási' : 'számla'}adat {selectedYear}-ben
          ehhez a szolgáltatáshoz. Amint rögzítesz leolvasást vagy számlát, itt jelenik meg a
          havi bontás — addig nem mutatunk kitalált értékeket.
        </p>
      )}

        <details className="mt-2 border-t border-[#E8EEF6]">
          <summary className="flex min-h-11 cursor-pointer items-center text-[13px] font-bold text-[#125E9F]">
            Számlatörténet ({group.bills.length})
          </summary>
          {group.bills.length === 0 ? (
            <p className="pb-3 text-[13px] text-[#5A6B84]">Még nincs számla ehhez a szolgáltatáshoz.</p>
          ) : (
            <ul className="flex flex-col pb-2">
              {sortBillsNewestFirst(group.bills).map((historyBill) => (
                <li key={historyBill.id} className="flex min-w-0 items-baseline justify-between gap-3 border-t border-[#EEF2F7] py-2.5 text-[12.5px] first:border-0">
                  <span className="min-w-0">
                    <b className="block break-words font-semibold leading-snug text-[#13233B]">{historyBill.type}</b>
                    <span className="block text-[#5A6B84]">
                      {formatDate(historyBill.dueDate)}
                      {historyBill.periodStart && historyBill.periodEnd
                        ? ` · ${formatDate(historyBill.periodStart)} – ${formatDate(historyBill.periodEnd)}`
                        : ''}
                      {historyBill.paidDate ? ` · kifizetve ${formatDate(historyBill.paidDate)}` : ' · nincs kifizetve'}
                    </span>
                  </span>
                  <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">{formatHUF(historyBill.total)}</b>
                </li>
              ))}
            </ul>
          )}
        </details>
      </section>
  );
}
