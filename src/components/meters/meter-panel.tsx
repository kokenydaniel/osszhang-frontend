'use client';

import { useEffect, useState } from 'react';
import { formatNumber, formatNumberMaxOneDecimal } from '@/utils';
import { Meter, MeterReading } from '@/types';
import { formatDate, compareDates } from '@/utils';
import { Button } from '@/components/ui/button';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { Input } from '@/components/ui/input';
import { ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, AreaChart, Area, Legend } from 'recharts';
import classNames from 'classnames';
import { motion, AnimatePresence } from 'motion/react';
import {
  DataTable,
  StatusPill,
  EmptyState,
  type DataTableColumn,
} from '@/components/design';
import {
  Edit3,
  Trash2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Bot,
  PlusCircle,
  Sparkles,
  Calendar,
  Gauge,
  Building2,
  CheckSquare,
  Square,
} from 'lucide-react';
import { CustomTooltip } from './meter-chart-tooltip';
import { useSessionOpen } from './meters-disclosure';
import { metersCalculations, type MeterChartPoint } from '@/calculations/meters';
import { utilitiesClient } from '@/lib/api-client';
import type { MonthlyWeather } from '@/types/utilities';

/** Megjelenítési egység: az m3 mindig m³ formában látszik (adat nem változik). */
function unitLabel(unit: string): string {
  return unit.trim().toLowerCase() === 'm3' ? 'm³' : unit;
}

/** Százalék magyar formátumban (tizedesvessző). */
function formatPercentHu(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

/**
 * Éves összesítő alcíme. Az érték a részleges hónap fogyasztását is
 * tartalmazza, ezért az alcím ezt ki is mondja (pl. „részleges
 * decemberrel · 11 teljes hónap”), nem csak a teljes hónapokat.
 */
const MONTH_WITH_SUFFIX: Record<string, string> = {
  január: 'januárral', február: 'februárral', március: 'márciussal',
  április: 'áprilissal', május: 'májussal', június: 'júniussal',
  július: 'júliussal', augusztus: 'augusztussal', szeptember: 'szeptemberrel',
  október: 'októberrel', november: 'novemberrel', december: 'decemberrel',
};

function yearTotalSublabel(partialMonthNames: string[], completeMonths: number): string {
  if (partialMonthNames.length === 0) {
    return `hiányos adat · ${completeMonths} teljes hónap`;
  }
  const partial = partialMonthNames.map((name) => MONTH_WITH_SUFFIX[name] ?? name).join(', ');
  return `részleges ${partial} · ${completeMonths} teljes hónap`;
}

export function MeterPanel({
  meter,
  selectedYear,
  isReader,
  onQuickReadingSubmit,
  onAiClick,
  onEditReading,
  onAddReading,
  onDeleteMeter,
  onDeleteReading,
  onDeleteReadingsBulk,
  weatherRefreshToken = 0,
}: {
  meter: Meter;
  selectedYear: number;
  isReader: boolean;
  onQuickReadingSubmit: (meterId: number, value: string) => void;
  onAiClick: (id: number) => void;
  onEditReading: (m: Meter, r: MeterReading) => void;
  onAddReading: (m: Meter) => void;
  onDeleteMeter: (id: number) => void;
  onDeleteReading: (mId: number, rId: number) => void;
  onDeleteReadingsBulk: (mId: number, rIds: number[]) => void;
  weatherRefreshToken?: number;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const [showFullHistory, setShowFullHistory] = useState(false);
  const [calcValue, setCalcValue] = useState('');
  const [selectedReadingIds, setSelectedReadingIds] = useState<Set<number>>(new Set());
  // Compact summary card by default; explicit opens are session-remembered.
  const [open, toggleOpen, setOpen] = useSessionOpen(`meter-${meter.id}`);
  const collapsed = !open;

  // A missing-reading / anomaly anchor link opens the target meter.
  useEffect(() => {
    const openFromHash = () => {
      if (window.location.hash === `#meter-${meter.id}`) setOpen(true);
    };
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    return () => window.removeEventListener('hashchange', openFromHash);
  }, [meter.id, setOpen]);
  // Érintős eszközön koppintásra nyílik a grafikon részletezője.
  const [touchChart, setTouchChart] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(hover: none), (pointer: coarse)');
    const update = () => setTouchChart(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  const weatherKey = `${meter.id}:${selectedYear}:${weatherRefreshToken}`;
  const [weatherState, setWeatherState] = useState<{
    key: string;
    data: MonthlyWeather | null;
    unavailable: boolean;
  } | null>(null);
  const weatherLoading = open && weatherState?.key !== weatherKey;
  const monthlyWeather = weatherState?.key === weatherKey ? weatherState.data : null;
  const weatherUnavailable = weatherState?.key === weatherKey && weatherState.unavailable;

  // Helyi időjárás csak lenyitott óránál kérődik le; kiesése nem
  // törheti a fogyasztási listát.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void utilitiesClient.getMonthlyWeather(meter.id, selectedYear).then((res) => {
      if (cancelled) return;
      setWeatherState({
        key: weatherKey,
        data: res ? (res[1] as MonthlyWeather) : null,
        unavailable: !res,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [open, meter.id, selectedYear, weatherKey]);

  const toggleReadingSelection = (id: number) => {
    setSelectedReadingIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (readings: MeterReading[]) => {
    if (selectedReadingIds.size === readings.length) {
      setSelectedReadingIds(new Set());
    } else {
      setSelectedReadingIds(new Set(readings.map((r) => r.id)));
    }
  };

  const chartData = metersCalculations.buildChartData(meter, selectedYear);
  const monthlySeries = metersCalculations.buildMonthlyConsumptionSeries(meter, selectedYear);
  const previousMonthlySeries = metersCalculations.buildMonthlyConsumptionSeries(meter, selectedYear - 1);
  const monthNamesFull = [
    'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
    'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
  ];
  const unit = unitLabel(meter.unit);
  const partialMonths = chartData.filter(
    (point) => point.idei !== null && (point.ideiPartial || point.ideiEstimated || point.ideiProvisional),
  );
  const meta = metersCalculations.getMeterMeta(meter.name);
  const { Icon, accent } = meta;
  // Solid design tokens only (the meta gradient classes are legacy):
  // same type colour family, flat surface, no shadow.
  const iconBg = meter.name.includes('Villany')
    ? 'bg-[#FDF0DC] text-[#9A5F04]'
    : meter.name.includes('Víz')
      ? 'bg-[#E3EFFB] text-[#2E7CD6]'
      : meter.name.includes('Gáz')
        ? 'bg-[#FDEBEC] text-[#B42332]'
        : 'bg-[#E3EEF9] text-[#125E9F]';
  const bar = meter.name.includes('Villany')
    ? 'bg-[#E8890C]'
    : meter.name.includes('Víz')
      ? 'bg-[#2E7CD6]'
      : meter.name.includes('Gáz')
        ? 'bg-[#DE3B4B]'
        : 'bg-[#1673C4]';
  const { yearTotal, prevYearTotal, trend, isYearComplete, isPrevYearComplete, yearCompleteMonths, prevYearCompleteMonths, yearPartialMonthNames, prevYearPartialMonthNames } =
    metersCalculations.buildYearTotals(meter, selectedYear);
  const { latestReading, latestOfficialReading, consumptionSinceOfficial } =
    metersCalculations.buildConsumptionSinceOfficial(meter);
  const now = new Date();
  const recordedThisMonth = meter.readings.some(
    (reading) => reading.year === now.getFullYear() && reading.month === now.getMonth() + 1,
  );
  const officialComparison = metersCalculations.buildOfficialPeriodsComparison(meter);
  const prediction = metersCalculations.buildNextOfficialPrediction(meter);

  const yearReadings = meter.readings
    .filter((r: MeterReading) => r.year === selectedYear)
    .sort((a, b) => compareDates(b.date, a.date) || b.id - a.id);
  const otherReadings = meter.readings
    .filter((r: MeterReading) => r.year !== selectedYear)
    .sort((a, b) => compareDates(b.date, a.date) || b.id - a.id);
  const displayReadings = showFullHistory ? [...yearReadings, ...otherReadings] : yearReadings;

  const currentVal = parseFloat(calcValue);
  const diff = latestReading && !isNaN(currentVal) ? metersCalculations.computeQuickReadingDiff(latestReading.value, currentVal) : 0;

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSaveCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calcValue || isNaN(currentVal) || diff < 0 || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onQuickReadingSubmit(meter.id, calcValue);
      setCalcValue('');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Mobil kártyán a „saját rögzítés” is jelvényként ül a fejléc jobb oldalán;
  // asztali táblázatban marad a sima szöveg (változatlan nézet).
  const readingTypeBadges = (r: MeterReading, plainAsBadge = false) => (
    <div className="flex flex-wrap items-center gap-1">
      {r.is_official && (
        <StatusPill status="success" size="xs">
          <Building2 size={9} aria-hidden /> szolgáltató leolvasta
        </StatusPill>
      )}
      {r.is_reset && (
        <StatusPill status="danger" size="xs">
          <RefreshCw size={9} aria-hidden /> csere
        </StatusPill>
      )}
      {r.is_estimated && (
        <StatusPill status="primary" size="xs">
          <Bot size={9} aria-hidden /> AI becslés
        </StatusPill>
      )}
      {!r.is_official && !r.is_reset && !r.is_estimated &&
        (plainAsBadge ? (
          <StatusPill status="neutral" size="xs">
            saját rögzítés
          </StatusPill>
        ) : (
          <span className="text-[0.7rem] text-muted-foreground/70">saját rögzítés</span>
        ))}
    </div>
  );

  // valueOnly: mobil kártyán csak az érték kerül a címke sorába, az időszak
  // részletei külön, balra zárt halvány sorba mennek (readingPeriodDetail).
  const readingConsumption = (r: MeterReading, alignRight: boolean, valueOnly = false) => {
    const interval = metersCalculations.buildReadingInterval(meter, r);
    if (interval.kind === 'estimated') {
      return <span className="text-xs text-muted-foreground">becsült állás</span>;
    }
    if (interval.kind === 'first') {
      return <span className="text-xs text-muted-foreground">kezdő állás</span>;
    }
    if (interval.kind === 'reset') {
      return <span className="text-xs text-muted-foreground">új mérő kezdő állása</span>;
    }
    if (interval.kind === 'invalid' || interval.consumption === null || !interval.previous) {
      return <span className="text-xs text-muted-foreground">nem számolható</span>;
    }
    const value = (
      <span className="text-sm font-semibold text-foreground tabular-nums">
        +{formatNumber(interval.consumption)}
        <span className="text-[0.65rem] font-normal text-muted-foreground ml-1">{unit}</span>
      </span>
    );
    if (valueOnly) return value;
    return (
      <span className={classNames('block', alignRight && 'text-right')}>
        {value}
        <span className="mt-0.5 block text-[0.65rem] leading-snug text-muted-foreground tabular-nums">
          {formatDate(interval.previous.date)} – {formatDate(r.date)} · {interval.days} nap
          {interval.dailyAverage !== null && ` · ${formatNumber(interval.dailyAverage)} ${unit}/nap`}
        </span>
      </span>
    );
  };

  /** Mobil kártya halvány részletsora az időszakról (null, ha nincs időszak). */
  const readingPeriodDetail = (r: MeterReading): string | null => {
    const interval = metersCalculations.buildReadingInterval(meter, r);
    if (interval.kind !== 'interval' || interval.consumption === null || !interval.previous) {
      return null;
    }
    const daily =
      interval.dailyAverage !== null ? ` · ${formatNumber(interval.dailyAverage)} ${unit}/nap` : '';
    return `${formatDate(interval.previous.date)} – ${formatDate(r.date)} · ${interval.days} nap${daily}`;
  };

  const readingColumns: DataTableColumn<MeterReading>[] = [
    {
      key: 'select',
      header: '',
      width: '5%',
      cell: (r) =>
        !isReader ? (
          <button
            type="button"
            onClick={() => toggleReadingSelection(r.id)}
            aria-pressed={selectedReadingIds.has(r.id)}
            aria-label={`${formatDate(r.date)} leolvasás kijelölése törléshez`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted-foreground hover:text-primary transition-colors lg:min-h-8 lg:min-w-8"
            title={selectedReadingIds.has(r.id) ? 'Kijelölés törlése' : 'Kijelölés'}
          >
            {selectedReadingIds.has(r.id) ? (
              <CheckSquare size={15} strokeWidth={2} className="text-primary" />
            ) : (
              <Square size={15} strokeWidth={2} />
            )}
          </button>
        ) : null,
    },
    {
      key: 'value',
      header: 'Állás',
      width: '22%',
      cell: (r) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className={classNames('flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]', iconBg)}>
            <Gauge size={13} strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm text-foreground tabular-nums">
              {formatNumber(r.value)}
              <span className="text-[0.7rem] font-normal text-muted-foreground ml-1">{unit}</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Dátum',
      width: '16%',
      cell: (r) => (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
          <Calendar size={10} strokeWidth={2.2} /> {formatDate(r.date)}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Típus',
      width: '24%',
      cell: (r) => readingTypeBadges(r),
    },
    {
      key: 'consumption',
      header: 'Időszak fogyasztása',
      align: 'right',
      width: '24%',
      cell: (r) => readingConsumption(r, true),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '12%',
      cell: (r) =>
        !isReader ? (
          <div className="flex items-center justify-end gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Leolvasás szerkesztése"
              aria-label={`${meter.name}: ${formatDate(r.date)} leolvasás szerkesztése`}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onEditReading(meter, r)}
            >
              <Edit3 size={13} aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Leolvasás törlése"
              aria-label={`${meter.name}: ${formatDate(r.date)} leolvasás törlése`}
              className="ml-1 text-muted-foreground hover:text-destructive"
              onClick={() => onDeleteReading(meter.id, r.id)}
            >
              <Trash2 size={13} aria-hidden />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <motion.section
      id={`meter-${meter.id}`}
      aria-label={`${meter.name} közműóra`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -1 }}
      className="scroll-mt-24 flex overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white target:ring-2 target:ring-[#1673C4]/50"
    >
      <div className={classNames('w-[3px] shrink-0', bar)} />
      <div className="flex-1 min-w-0">
        <header className="border-b border-[#D9E2EF] bg-white">
          <button
            type="button"
            onClick={toggleOpen}
            aria-expanded={open}
            aria-label={`${meter.name} részleteinek ${open ? 'összecsukása' : 'megnyitása'}`}
            className="flex min-h-[64px] w-full min-w-0 items-center gap-2.5 p-3.5 text-left hover:bg-[#EEF4FB] sm:min-h-11 sm:px-5 sm:py-4"
          >
            <span className={classNames('flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]', iconBg)}>
              <Icon size={18} strokeWidth={2} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[15px] font-bold leading-tight tracking-tight text-foreground sm:text-base">
                {meter.location ? `${meter.location} · ${meter.name}` : meter.name}
              </span>
              <span className="mt-0.5 block break-words text-xs leading-tight text-muted-foreground">
                {unit} · {meter.location} ·{' '}
                {recordedThisMonth ? 'tárgyhavi megvan' : 'tárgyhavi állás még nincs'}
                {latestReading ? ` · ${formatDate(latestReading.date)}` : ''}
              </span>
            </span>
            <span className={recordedThisMonth ? 'shrink-0 max-sm:hidden' : 'shrink-0'}>
              <StatusPill status={recordedThisMonth ? 'success' : 'warning'} dot>
                {recordedThisMonth ? 'Tárgyhavi megvan' : 'Még nincs'}
              </StatusPill>
            </span>
            <b className="shrink-0 whitespace-nowrap tabular-nums text-[15px] text-[#13233B]">
              {latestReading ? (
                <>
                  {formatNumber(latestReading.value)}
                  <span className="ml-1 text-xs font-semibold text-[#5A6B84]">{unit}</span>
                </>
              ) : (
                '—'
              )}
            </b>
            <ChevronDown
              size={16}
              aria-hidden
              className={classNames('shrink-0 text-[#5A6B84] transition-transform', open && 'rotate-180')}
            />
          </button>
          {!open && !isReader ? (
            <div className="px-3.5 pb-3 sm:px-5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onAddReading(meter)}
                className="min-h-11 w-full font-bold sm:w-auto"
                aria-label={`${meter.name}: állás felvitele`}
              >
                <PlusCircle size={14} aria-hidden /> Állás felvitele
              </Button>
            </div>
          ) : null}
          {open && !isReader ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#D9E2EF] px-4 py-3 sm:px-5">
              <Button
                size="sm"
                onClick={() => onAddReading(meter)}
                className="min-h-11 flex-1 sm:flex-none"
                aria-label={`${meter.name}: új leolvasás rögzítése`}
              >
                <PlusCircle size={13} aria-hidden /> Leolvasás
              </Button>
              <TierGatedButton
                feature="ai"
                featureLabel="AI fogyasztás-becslés"
                size="sm"
                variant="outline"
                onClick={() => onAiClick(meter.id)}
                className="min-h-11 flex-1 sm:flex-none"
                aria-label={`${meter.name}: AI fogyasztás-becslés`}
              >
                <Sparkles size={13} aria-hidden /> AI
              </TierGatedButton>
              {/* A törlés szándékosan elkülönül a többi művelettől. */}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                title="Közműóra törlése"
                aria-label={`${meter.name} közműóra törlése`}
                className="ml-1 min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                onClick={() => onDeleteMeter(meter.id)}
              >
                <Trash2 size={13} aria-hidden />
              </Button>
            </div>
          ) : null}
        </header>

        {/* Összecsukva csak az összegző sor látszik. */}
        <div className={classNames(collapsed && 'hidden')}>

        <div
          className={classNames(
            'grid grid-cols-2 gap-px border-b border-border bg-border',
            officialComparison ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
          )}
        >
          <div className="min-w-0 bg-card p-3 sm:p-4 sm:px-5">
            <p className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">{selectedYear} összes{isYearComplete ? '' : ' eddig'}</p>
            <p className="mt-1 whitespace-nowrap text-base font-semibold tabular-nums text-foreground sm:text-lg">
              {formatNumber(yearTotal)}
              <span className="text-xs text-muted-foreground font-normal ml-1">{unit}</span>
            </p>
            {!isYearComplete && (
              <p className="text-[0.65rem] mt-0.5 text-muted-foreground/70">{yearTotalSublabel(yearPartialMonthNames, yearCompleteMonths)}</p>
            )}
            {trend !== null && (
              <p className={classNames('text-[0.65rem] mt-0.5 font-medium tabular-nums', trend < 0 ? 'text-[#177A4C]' : trend > 0 ? 'text-[#9A5F04]' : 'text-muted-foreground')}>
                {trend > 0 ? '+' : ''}
                {formatPercentHu(trend)} vs tavaly
              </p>
            )}
          </div>
          <div className="min-w-0 bg-card p-3 sm:p-4 sm:px-5">
            <p className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">{selectedYear - 1} összes{isPrevYearComplete ? '' : ' eddig'}</p>
            <p className="mt-1 whitespace-nowrap text-base font-semibold tabular-nums text-muted-foreground sm:text-lg">
              {formatNumber(prevYearTotal)}
              <span className="text-xs font-normal ml-1">{unit}</span>
            </p>
            <p className="text-[0.65rem] mt-0.5 text-muted-foreground/70">{isPrevYearComplete ? `${selectedYear - 1} teljes év` : yearTotalSublabel(prevYearPartialMonthNames, prevYearCompleteMonths)}</p>
          </div>
          {officialComparison && (
            <div className="min-w-0 bg-[#F7F9FC] p-3 sm:p-4 sm:px-5">
              <p className="text-[0.65rem] font-medium uppercase tracking-wider text-primary">
                {new Date(officialComparison.currentPeriod.end.date).getFullYear()}. évi elszámolás
              </p>
              <p className="mt-1 whitespace-nowrap text-base font-semibold tabular-nums text-foreground sm:text-lg">
                {formatNumber(officialComparison.currentPeriod.consumption)}
                <span className="text-xs text-muted-foreground font-normal ml-1">{unit}</span>
              </p>
              {officialComparison.previousPeriod ? (
                <p className="text-[0.65rem] mt-0.5 text-muted-foreground/80 tabular-nums">
                  {new Date(officialComparison.previousPeriod.end.date).getFullYear()}. évi: {formatNumber(officialComparison.previousPeriod.consumption)} {unit}
                  {officialComparison.trend !== null && (
                    <span className={classNames('ml-1 font-medium', officialComparison.trend < 0 ? 'text-[#177A4C]' : officialComparison.trend > 0 ? 'text-[#9A5F04]' : '')}>
                      ({officialComparison.trend > 0 ? '+' : ''}{formatPercentHu(officialComparison.trend)})
                    </span>
                  )}
                </p>
              ) : (
                <p className="text-[0.65rem] mt-0.5 text-muted-foreground/70">Nincs korábbi elszámolás</p>
              )}
            </div>
          )}
          <div className="min-w-0 bg-card p-3 sm:p-4 sm:px-5">
            <p className="text-[0.65rem] font-medium uppercase tracking-wider text-muted-foreground">Leolvasás óta</p>
            {consumptionSinceOfficial !== null && latestOfficialReading ? (
              <>
                <p className="mt-1 whitespace-nowrap text-base font-semibold tabular-nums text-foreground sm:text-lg">
                  {formatNumber(consumptionSinceOfficial)}
                  <span className="text-xs text-muted-foreground font-normal ml-1">{unit}</span>
                </p>
                <p className="text-[0.65rem] mt-0.5 text-muted-foreground/70">{formatDate(latestOfficialReading.date)} óta</p>

                {prediction && (
                  <p className={classNames('text-[0.65rem] mt-1.5 font-medium tabular-nums',
                    prediction.trend !== null
                      ? (prediction.trend <= 0 ? 'text-[#177A4C]' : 'text-[#9A5F04]')
                      : 'text-muted-foreground')}>
                    Várható: ~{formatNumber(prediction.predictedConsumption)} {unit}
                    {prediction.trend !== null && (
                      <span> ({prediction.trend <= 0 ? 'kevesebb' : 'több'})</span>
                    )}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground mt-2">Nincs még hivatalos</p>
            )}
          </div>
        </div>

        {latestReading && !isReader && (
          <div className="border-b border-[#D9E2EF] bg-[#F7F9FC] p-3.5 sm:p-4 sm:px-5">
            <form onSubmit={handleSaveCalc} className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor={`quick-reading-${meter.id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#13233B]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1673C4]" aria-hidden />
                  Új állás ({unit})
                </label>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  Utolsó: {formatNumber(latestReading.value)} {unit} · {formatDate(latestReading.date)}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 sm:flex-none">
                  <Input
                    id={`quick-reading-${meter.id}`}
                    type="number"
                    inputMode="decimal"
                    placeholder="Aktuális állás"
                    aria-describedby={`quick-reading-hint-${meter.id}`}
                    value={calcValue}
                    onChange={(e) => setCalcValue(e.target.value)}
                    className="h-11 w-full text-sm sm:h-8 sm:w-40 sm:text-xs"
                  />
                  <p
                    id={`quick-reading-hint-${meter.id}`}
                    className={classNames(
                      'mt-1 min-h-4 text-[0.65rem] font-medium tabular-nums',
                      !calcValue
                        ? 'text-muted-foreground'
                        : diff >= 0
                          ? 'text-[#177A4C]'
                          : 'text-[#B42332]',
                    )}
                    aria-live="polite"
                  >
                    {!calcValue
                      ? 'Add meg az aktuális állást a rögzítéshez.'
                      : `${diff >= 0 ? `+${formatNumber(diff)}` : formatNumber(diff)} ${unit}${diff < 0 ? ' · kisebb az utolsónál!' : ''}`}
                  </p>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!calcValue || isNaN(currentVal) || diff < 0}
                  loading={isSubmitting}
                  aria-label={`${meter.name}: új állás rögzítése`}
                  className="min-h-11 w-full shrink-0 disabled:bg-[#EEF4FB] disabled:text-[#5A6B84] disabled:opacity-100 disabled:ring-1 disabled:ring-[#D9E2EF] sm:min-h-0 sm:w-auto"
                >
                  Rögzítés
                </Button>
              </div>
            </form>
          </div>
        )}

        <div
          className="border-b border-[#D9E2EF] p-3 sm:p-4"
          role="img"
          aria-label={`${meter.name} havi fogyasztása ${selectedYear - 1} és ${selectedYear} összehasonlításában, ${unit} mértékegységben${partialMonths.length > 0 ? `; részleges vagy becsült hónap: ${partialMonths.map((point) => point.monthName).join(', ')}` : ''}`}
        >
          <div className="h-[180px] sm:h-[240px] lg:h-[280px]"><ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#D9E2EF" />
              <XAxis
                dataKey="monthName"
                axisLine={false}
                tickLine={false}
                interval={0}
                minTickGap={0}
                tickMargin={6}
                angle={-35}
                textAnchor="end"
                height={44}
                tick={{ fontSize: 11, fill: '#5A6B84' }}
                tickFormatter={(monthName: string) => {
                  const point = chartData.find((item) => item.monthName === monthName);
                  const provisional =
                    point &&
                    point.idei !== null &&
                    (point.ideiPartial || point.ideiEstimated || point.ideiProvisional);
                  return provisional ? `${monthName}~` : monthName;
                }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={48}
                tick={{ fontSize: 11, fill: '#5A6B84' }}
                tickFormatter={(value: number) => formatNumber(value)}
              />
              <Tooltip content={<CustomTooltip />} trigger={touchChart ? 'click' : 'hover'} wrapperStyle={{ maxWidth: 'calc(100vw - 4rem)', outline: 'none' }} />
              <Legend
                verticalAlign="top"
                align="right"
                iconType="line"
                wrapperStyle={{ fontSize: 12, paddingBottom: 4 }}
              />
              <Area
                type="monotone"
                dataKey="tavalyi"
                stroke="#8CA0B8"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="transparent"
                name={`${selectedYear - 1} (tavalyi)`}
              />
              <Area
                type="monotone"
                dataKey="idei"
                stroke={accent}
                strokeWidth={2}
                fill={accent}
                fillOpacity={0.12}
                name={`${selectedYear} (idei)`}
                activeDot={{ r: 4, fill: accent, stroke: 'white', strokeWidth: 2 }}
                dot={(props: { cx?: number; cy?: number; payload?: MeterChartPoint }) => {
                  const point = props.payload;
                  const provisional =
                    point &&
                    point.idei !== null &&
                    (point.ideiPartial || point.ideiEstimated || point.ideiProvisional);
                  if (!provisional || props.cx === undefined || props.cy === undefined) {
                    return <g key={point?.monthName ?? 'dot'} />;
                  }
                  return (
                    <g key={point.monthName}>
                      <title>{`${point.monthName}: részleges vagy becsült hónap`}</title>
                      <circle
                        cx={props.cx}
                        cy={props.cy}
                        r={5}
                        fill="white"
                        stroke={accent}
                        strokeWidth={2}
                        strokeDasharray="2.5 2"
                      />
                    </g>
                  );
                }}
              />
            </AreaChart>
          </ResponsiveContainer></div>
        </div>

        <div className="border-b border-[#D9E2EF] px-4 py-3 sm:px-5">
          <h3 className="text-sm font-bold text-[#13233B]">
            Havi fogyasztás naptári hónapra ({selectedYear})
          </h3>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Akkor is hónapra bontva mutatjuk, ha az állást nem hónap végén, ritkábban vagy egy
            hónapban többször rögzíted: a valódi leolvasások közötti fogyasztást naparányosan
            osztjuk szét a hónapokra. Az AI-becslés csak a kihagyott hónapok eloszlását segíti,
            az összeg a valódi leolvasások különbsége marad.
          </p>
          {weatherLoading ? (
            <p role="status" className="mt-1.5 text-xs leading-relaxed text-[#5A7188]">
              Helyi időjárás betöltése…
            </p>
          ) : monthlyWeather && !monthlyWeather.locationConfigured ? (
            <p className="mt-1.5 text-xs leading-relaxed text-[#9A5B06]">
              Időjárás még nincs: állíts be helyet fent, az „Időjárási hely” résznél.
              Országos átlagot nem mutatunk.
            </p>
          ) : weatherUnavailable || monthlyWeather?.status === 'unavailable' ? (
            <p className="mt-1.5 text-xs leading-relaxed text-[#9A5B06]">
              Az időjárási adatforrás most nem elérhető; a fogyasztás és a tavalyi
              összehasonlítás ettől még látszik.
            </p>
          ) : null}
          <ul className="mt-2 flex flex-col" aria-label={`${meter.name} havi fogyasztása ${selectedYear}-ban, legutolsó hónap felül`}>
            {[...monthlySeries]
              .filter((point) => {
                const now = new Date();
                return selectedYear !== now.getFullYear() || point.month <= now.getMonth() + 1;
              })
              .reverse()
              .map((point) => {
                const previous = previousMonthlySeries[point.month - 1];
                const weatherMonth = monthlyWeather?.months.find((row) => row.month === point.month);
                const currentWeather = weatherMonth?.current ?? null;
                const previousWeather = weatherMonth?.previous ?? null;
                const comparable =
                  point.consumption != null &&
                  previous?.consumption != null &&
                  point.isComplete &&
                  previous.isComplete;
                const diff = comparable ? point.consumption! - previous!.consumption! : null;
                const diffPercent =
                  diff != null && previous!.consumption! !== 0
                    ? (diff / previous!.consumption!) * 100
                    : null;
                const verdict =
                  point.consumption == null
                    ? null
                    : !point.isComplete
                      ? 'részleges hónap, még nem hasonlítható véglegesen'
                      : previous?.consumption == null
                        ? 'tavalyi adat nincs, nem hasonlítható'
                        : !previous.isComplete
                          ? 'tavalyi hónap részleges, nem hasonlítható véglegesen'
                          : diff === 0
                            ? 'ugyanannyi, mint tavaly'
                            : diff! < 0
                              ? `${formatNumberMaxOneDecimal(Math.abs(diff!))} ${unit}-rel kevesebb${diffPercent != null ? ` (${formatPercentHu(Math.abs(diffPercent))}-kal kevesebb)` : ''}`
                              : `${formatNumberMaxOneDecimal(diff!)} ${unit}-rel több${diffPercent != null ? ` (${formatPercentHu(diffPercent)}-kal több)` : ''}`;
                const verdictClass =
                  diff == null || diff === 0
                    ? 'text-[#5A7188]'
                    : diff < 0
                      ? 'text-[#137333]'
                      : 'text-[#B3261E]';
                const resolvedServiceType = metersCalculations.resolveMeterServiceType(meter);
                const isGas = resolvedServiceType === 'gas';
                const isElectricity = resolvedServiceType === 'electricity';
                const adjusted =
                  isGas &&
                  comparable &&
                  currentWeather &&
                  previousWeather &&
                  !currentWeather.isPartial &&
                  !previousWeather.isPartial
                    ? metersCalculations.weatherAdjustedComparison({
                        consumption: point.consumption,
                        previousConsumption: previous?.consumption,
                        heatingDegreeDays: currentWeather.heatingDegreeDays,
                        previousHeatingDegreeDays: previousWeather.heatingDegreeDays,
                      })
                    : null;
                const formatTemp = (value: number | null | undefined) =>
                  value == null ? 'nincs adat' : `${formatNumberMaxOneDecimal(value)} °C`;
                return (
                  <li
                    key={point.month}
                    className="min-w-0 border-b border-[#EEF2F8] py-2 text-[13px] last:border-0"
                  >
                    <div className="flex min-w-0 items-baseline justify-between gap-3">
                      <span className="min-w-0 break-words font-bold text-[#13233B]">
                        {monthNamesFull[point.month - 1]} {selectedYear}
                        {point.consumption != null && (point.isPartial || point.isEstimated || point.isProvisional) ? (
                          <span className="ml-1.5 inline-block rounded-full bg-[#FDF6E9] px-1.5 py-0.5 align-middle text-[11px] font-semibold text-[#9A5B06]">
                            {point.isProvisional ? 'előzetes' : point.isEstimated ? 'becsült eloszlás' : 'részleges'}
                          </span>
                        ) : null}
                      </span>
                      <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                        {point.consumption != null ? (
                          <>
                            {formatNumber(point.consumption)}{' '}
                            <span className="text-[11px] font-semibold text-[#5A6B84]">{unit}</span>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-[#8A9BB3]">nincs adat</span>
                        )}
                      </b>
                    </div>
                    {point.consumption != null ? (
                      <p className="mt-0.5 leading-snug text-[#40596F]">
                        Tavaly ({selectedYear - 1}):{' '}
                        {previous?.consumption != null
                          ? `${formatNumber(previous.consumption)} ${unit}`
                          : 'nincs adat'}
                        {verdict ? (
                          <>
                            {' · '}
                            <span className={`font-semibold ${verdictClass}`}>{verdict}</span>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                    {monthlyWeather?.locationConfigured && (currentWeather || previousWeather) ? (
                      <>
                        <p className="mt-0.5 leading-snug text-[#40596F]">
                          Időjárás: átlag {formatTemp(currentWeather?.meanTemperature)}
                          {' · '}tavaly {formatTemp(previousWeather?.meanTemperature)}
                          {currentWeather?.isPartial ? ' · idei időjárás részleges hónapra szól' : ''}
                        </p>
                        {isElectricity ? (
                          <p className="mt-0.5 leading-snug text-[#40596F]">
                            Legmelegebb nap: {formatTemp(currentWeather?.maxTemperature)}
                            {' · '}tavaly {formatTemp(previousWeather?.maxTemperature)}
                            {' · '}hőségnap (legalább 30 °C):{' '}
                            {currentWeather?.heatDays ?? 'nincs adat'} idén,{' '}
                            {previousWeather?.heatDays ?? 'nincs adat'} tavaly
                          </p>
                        ) : null}
                      </>
                    ) : null}
                    {adjusted && adjusted.changePercent != null ? (
                      <p className="mt-0.5 leading-snug text-[#40596F]">
                        <span className={`font-semibold ${adjusted.changePercent < 0 ? 'text-[#137333]' : adjusted.changePercent > 0 ? 'text-[#B3261E]' : 'text-[#5A7188]'}`}>
                          Időjárással korrigálva kb.{' '}
                          {formatPercentHu(Math.abs(adjusted.changePercent))}-kal{' '}
                          {adjusted.changePercent < 0
                            ? 'kevesebb'
                            : adjusted.changePercent > 0
                              ? 'több'
                              : 'ugyanannyi'}
                          .
                        </span>{' '}
                        <span className="text-xs text-[#5A7188]">
                          Számítás: tavalyi {formatNumberMaxOneDecimal(previous!.consumption!)} {unit} × idei
                          fűtési foknap {formatNumberMaxOneDecimal(currentWeather!.heatingDegreeDays!)} /
                          tavalyi {formatNumberMaxOneDecimal(previousWeather!.heatingDegreeDays!)} = várható{' '}
                          {formatNumberMaxOneDecimal(adjusted.expected)} {unit}; idei{' '}
                          {formatNumberMaxOneDecimal(point.consumption!)} {unit}.
                        </span>
                      </p>
                    ) : null}
                  </li>
                );
              })}
          </ul>
          {monthlyWeather?.locationConfigured ? (
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A7188]">
              Időjárás forrása:{' '}
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-[#125E9F] underline-offset-2 hover:underline"
              >
                Open-Meteo
              </a>
              {monthlyWeather.locationLabel ? ` · hely: ${monthlyWeather.locationLabel}` : ''}
              {' · '}durva koordinátára számolva, tájékoztató jellegű.
              {monthlyWeather.status === 'stale'
                ? ' A forrás kiesése miatt korábbi, eltárolt adat látszik.'
                : ''}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
          aria-label={`${meter.name} leolvasási előzményeinek ${showHistory ? 'bezárása' : 'megnyitása'}`}
          className="flex min-h-11 w-full items-center justify-between px-4 py-3 text-xs font-medium text-muted-foreground hover:bg-muted/40 transition-colors sm:px-5"
        >
          <span className="inline-flex items-center gap-2">
            <Calendar size={12} strokeWidth={2.2} aria-hidden />
            {meter.readings.length} leolvasás összesen · {yearReadings.length} idén
          </span>
          {showHistory ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}
        </button>

        <AnimatePresence initial={false}>
          {showHistory && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden border-t border-border"
            >
              {displayReadings.length === 0 ? (
                <EmptyState icon={Gauge} title="Nincs leolvasás" description="Még nincs rögzített állás ebben az időszakban." className="m-4" />
              ) : (
                <>
                  {!isReader && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-1 pt-3">
                      <button
                        type="button"
                        onClick={() => toggleSelectAll(displayReadings)}
                        aria-pressed={
                          selectedReadingIds.size === displayReadings.length && displayReadings.length > 0
                        }
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[8px] px-2 text-xs text-muted-foreground transition-colors hover:text-foreground sm:min-h-0"
                      >
                        {selectedReadingIds.size === displayReadings.length && displayReadings.length > 0 ? (
                          <CheckSquare size={13} className="text-primary" />
                        ) : (
                          <Square size={13} />
                        )}
                        {selectedReadingIds.size === displayReadings.length && displayReadings.length > 0
                          ? 'Kijelölés megszüntetése'
                          : 'Összes kijelölése'}
                      </button>
                      {selectedReadingIds.size > 0 && (
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => {
                            onDeleteReadingsBulk(meter.id, Array.from(selectedReadingIds));
                            setSelectedReadingIds(new Set());
                          }}
                          className="ml-3 min-h-11 gap-1.5 px-3 sm:min-h-0"
                          aria-label={`${selectedReadingIds.size} kijelölt leolvasás törlése (${meter.name})`}
                        >
                          <Trash2 size={11} aria-hidden />
                          {selectedReadingIds.size} törlése
                        </Button>
                      )}
                    </div>
                  )}
                  {/* Mobil: kártyák vízszintes görgetés nélkül; a táblázat lg-től
                      látszik. A rejtett változat display:none, így nem
                      fókuszálható; a gyors rögzítés id-ja nem duplikálódik. */}
                  {/* Kompakt kártya: fejléc (állás+dátum / típusjelvény),
                      címke–érték egy sorban, halvány részletsor, egysoros
                      műveletsáv (kijelölés balra, szerkesztés/törlés jobbra). */}
                  <ul className="flex flex-col px-3.5 py-1 sm:px-4 lg:hidden">
                    {displayReadings.map((r) => {
                      const periodDetail = readingPeriodDetail(r);
                      return (
                      <li key={r.id} className="border-b border-[#D9E2EF] bg-white py-3 last:border-0">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={classNames(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]',
                                iconBg,
                              )}
                              aria-hidden
                            >
                              <Gauge size={13} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-base font-semibold tabular-nums text-foreground">
                                {formatNumber(r.value)}
                                <span className="ml-1 text-[0.7rem] font-normal text-muted-foreground">
                                  {unit}
                                </span>
                              </p>
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {formatDate(r.date)}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0 pt-0.5 [&>div]:justify-end">{readingTypeBadges(r, true)}</div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <span className="text-xs text-muted-foreground">Időszak fogyasztása</span>
                          {readingConsumption(r, true, true)}
                        </div>
                        {periodDetail ? (
                          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                            {periodDetail}
                          </p>
                        ) : null}
                        {!isReader ? (
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleReadingSelection(r.id)}
                              aria-pressed={selectedReadingIds.has(r.id)}
                              aria-label={`${formatDate(r.date)} leolvasás kijelölése törléshez`}
                              className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-[8px] px-1.5 text-xs font-medium text-muted-foreground hover:text-primary"
                            >
                              {selectedReadingIds.has(r.id) ? (
                                <CheckSquare size={15} strokeWidth={2} className="text-primary" aria-hidden />
                              ) : (
                                <Square size={15} strokeWidth={2} aria-hidden />
                              )}
                              Kijelölés
                            </button>
                            <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11 flex-1 px-2.5 sm:flex-none"
                                onClick={() => onEditReading(meter, r)}
                                aria-label={`${meter.name}: ${formatDate(r.date)} leolvasás szerkesztése`}
                              >
                                <Edit3 size={13} aria-hidden /> Szerkesztés
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="min-h-11 flex-1 px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive sm:flex-none"
                                onClick={() => onDeleteReading(meter.id, r.id)}
                                aria-label={`${meter.name}: ${formatDate(r.date)} leolvasás törlése`}
                              >
                                <Trash2 size={13} aria-hidden /> Törlés
                              </Button>
                            </div>
                          </div>
                        ) : null}
                      </li>
                      );
                    })}
                  </ul>
                  <div className="hidden p-4 lg:block">
                    <DataTable
                      columns={readingColumns}
                      data={displayReadings}
                      rowKey={(r) => r.id}
                      minWidth="640px"
                      className="!border-[#D9E2EF]"
                      dense
                    />
                  </div>
                  {otherReadings.length > 0 && !showFullHistory && (
                    <button
                      type="button"
                      onClick={() => setShowFullHistory(true)}
                      aria-label={`${meter.name}: további ${otherReadings.length} leolvasás megjelenítése`}
                      className="min-h-11 w-full px-4 py-2.5 text-xs font-medium text-primary hover:bg-muted/40 transition-colors border-t border-border sm:px-5"
                    >
                      További {otherReadings.length} leolvasás megjelenítése…
                    </button>
                  )}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        </div>
      </div>
    </motion.section>
  );
}
