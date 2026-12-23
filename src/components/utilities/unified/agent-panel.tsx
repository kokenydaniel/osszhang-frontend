'use client';

import { useState } from 'react';
import {
  Bot,
  CalendarClock,
  Check,
  CloudSun,
  ExternalLink,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/design';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import { isUtilityAssignmentTask, type UtilityDocumentSignal } from '@/calculations/utility-document-link';
import type {
  UtilityAgentOverview,
  UtilityAgentServiceOverview,
  UtilityAgentTask,
  UtilityServiceType,
} from '@/types/utilities';

export type AgentTaskAction = 'approve' | 'dismiss' | 'snooze' | 'undo';

interface AgentPanelProps {
  overview: UtilityAgentOverview | null;
  agentService: UtilityAgentServiceOverview | null;
  serviceLabel: string;
  serviceType: UtilityServiceType;
  serviceId: number | null;
  canEdit: boolean;
  /** Document/meter state of the shown bill, from the user's own choices. */
  documentSignal?: UtilityDocumentSignal | null;
  onTaskAction: (task: UtilityAgentTask, action: AgentTaskAction) => Promise<boolean>;
}

export interface AgentDocumentSummary {
  withDocumentAndMeter: number;
  withDocumentOnly: number;
  withoutDocument: number;
}

function confidenceLabel(confidence: number | null | undefined): string | null {
  if (confidence == null || !Number.isFinite(confidence)) return null;
  const percent = confidence <= 1 ? Math.round(confidence * 100) : Math.round(confidence);
  return `Bizonyosság: ${percent}%`;
}

/**
 * Short AI status/decision signal on the simple main tabs. A pending
 * decision is highlighted; otherwise one compact status line keeps
 * the agent discoverable without taking over the bill/meter list.
 * Details and approval open on tap.
 */
export function AgentDecisionBanner({
  overview,
  documentSummary,
  onOpen,
}: {
  overview: UtilityAgentOverview | null;
  /** This month's bills by attached document / chosen meter. */
  documentSummary?: AgentDocumentSummary;
  onOpen: () => void;
}) {
  const pending = (overview?.tasks ?? []).filter(
    (task) => task.status === 'pending' && !isUtilityAssignmentTask(task),
  );
  if (pending.length === 0) {
    const summary = documentSummary;
    const summaryText = summary
      ? [
          summary.withDocumentAndMeter > 0
            ? `${summary.withDocumentAndMeter} tételhez csatolt számla és választott óra alapján számol`
            : null,
          summary.withDocumentOnly > 0
            ? `${summary.withDocumentOnly} tételhez csatolt számla alapján, óra nélkül számol`
            : null,
          summary.withoutDocument > 0
            ? `${summary.withoutDocument} tételhez nincs csatolt számla`
            : null,
        ].filter(Boolean).join(' · ')
      : '';
    return (
      <section
        aria-label="AI ügynök állapota"
        className="flex min-w-0 flex-col gap-2.5 rounded-[12px] border border-[#D9E2EF] bg-[#F7FBFF] px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-white text-[#125E9F]" aria-hidden>
            <Bot size={17} />
          </span>
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-[#40596F]">
          <b className="text-[#13233B]">AI ügynök: nincs döntésre váró teendő.</b>{' '}
          {summaryText
            ? `${summaryText}.`
            : 'Számlát a tételnél csatolhatsz, a hozzá tartozó órával együtt; nem kötelező.'}
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" className="min-h-11 w-full shrink-0 font-bold sm:w-auto" onClick={onOpen}>
          AI részletek
        </Button>
      </section>
    );
  }
  return (
    <section
      aria-label="AI ügynök döntésre vár"
      className="flex min-w-0 flex-col gap-2.5 rounded-[12px] border border-[#F0D9AE] bg-[#FDF6E9] p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-white text-[#9A5B06]" aria-hidden>
        <Bot size={17} />
      </span>
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-[#7A4A06]">
        <b>AI ügynök: {pending.length} döntés vár.</b>{' '}
        <span className="break-words">{pending[0].title}</span>
        {pending.length > 1 ? ` És még ${pending.length - 1} teendő.` : ''}
      </p>
      <Button type="button" size="sm" className="min-h-11 shrink-0 font-bold" onClick={onOpen}>
        Megnézem
      </Button>
    </section>
  );
}

export function AgentPanel({ overview, agentService, serviceLabel, serviceType, serviceId, canEdit, documentSignal, onTaskAction }: AgentPanelProps) {
  const [busyTaskId, setBusyTaskId] = useState<string | number | null>(null);
  const [lastApproved, setLastApproved] = useState<UtilityAgentTask | null>(null);
  const tasks = (overview?.tasks ?? []).filter(
    (task) =>
      (task.status === 'pending' || task.status === 'snoozed')
      && !isUtilityAssignmentTask(task)
      && (serviceId != null && task.serviceId === serviceId),
  );
  const forecast = agentService?.forecast ?? null;
  const weather = agentService?.weather ?? null;
  // Filter by the selected service type (not the possibly unmatched agent
  // overview entry) and drop records that would render identically.
  const tariffs = (overview?.tariffs ?? [])
    .filter((tariff) => tariff.serviceType === serviceType)
    .filter((tariff, index, all) => {
      const key = [
        tariff.tariffName, tariff.contractType, tariff.providerName,
        tariff.effectiveFrom, tariff.effectiveTo, tariff.sourceName, tariff.sourceUrl,
      ].join('|');
      return all.findIndex((other) => [
        other.tariffName, other.contractType, other.providerName,
        other.effectiveFrom, other.effectiveTo, other.sourceName, other.sourceUrl,
      ].join('|') === key) === index;
    });
  const usage = overview?.usage ?? null;
  const quota = agentService?.quota ?? null;
  const lastChecked = overview?.generatedAt
    ?? weather?.checkedAt
    ?? tariffs.find((tariff) => tariff.lastCheckedAt)?.lastCheckedAt
    ?? null;

  const act = async (task: UtilityAgentTask, action: AgentTaskAction) => {
    setBusyTaskId(task.id);
    try {
      const ok = await onTaskAction(task, action);
      if (ok && action === 'approve') setLastApproved(task);
      if (ok && action === 'undo') setLastApproved(null);
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <section aria-label="Közmű AI ügynök teendői" className="min-w-0 rounded-[16px] border border-[#D9E2EF] bg-white p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] bg-[#E3EEF9] text-[#0B3D6E]" aria-hidden>
          <Bot size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold text-[#13233B]">AI ügynök · {serviceLabel}</h3>
          <p className="mt-0.5 text-[12.5px] leading-snug text-[#5A6B84]">
            Figyeli a fogyasztást, a várható számlát, a kedvezményes keretet, a tarifát és az
            időjárást ennél a szerződésnél. Csak akkor szól, ha döntés kell, és semmit nem
            módosít a jóváhagyásod nélkül. Dokumentum feltöltése nem kötelező.
            {lastChecked ? ` Utolsó ellenőrzés: ${formatDate(lastChecked)}.` : ''}
            {usage ? ` Dokumentum-felismerés ebben a hónapban: ${usage.used}/${usage.limit}.` : ''}
          </p>
        </div>
        {tasks.length > 0 ? <StatusPill status="warning">{tasks.length} döntés vár</StatusPill> : null}
      </div>

      {documentSignal ? (
        <p className={`mt-3 rounded-[12px] p-3.5 text-[13px] leading-relaxed ${
          documentSignal.kind === 'ai'
            ? 'bg-[#E7F6EE] font-semibold text-[#177A4C]'
            : 'bg-[#F7F9FC] text-[#5A6B84]'
        }`}>
          <b>{documentSignal.label}.</b> {documentSignal.detail}
        </p>
      ) : null}

      {!overview ? (
        <p className="mt-3 rounded-[12px] bg-[#F7F9FC] p-3.5 text-[13px] leading-relaxed text-[#5A6B84]">
          Az ügynök adatai most nem érhetők el. A számlák, órák és kifizetések ettől függetlenül
          működnek, kézi rögzítéssel is.
        </p>
      ) : tasks.length === 0 ? (
        <p className="mt-3 inline-flex items-center gap-2 rounded-[12px] bg-[#E7F6EE] p-3.5 text-[13px] font-semibold text-[#177A4C]">
          <Check size={16} aria-hidden /> Nincs teendőd: az ügynök nem talált döntésre váró eltérést.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {tasks.map((task) => (
            <li key={String(task.id)} className="min-w-0 rounded-[13px] border border-[#D9E2EF] bg-[#FBFCFE] p-3.5">
              <div className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1.5">
                <h4 className="min-w-0 flex-1 text-sm font-bold leading-snug text-[#13233B]">{task.title}</h4>
                {task.financialImpact != null ? (
                  <b className="shrink-0 whitespace-nowrap text-sm tabular-nums text-[#0B3D6E]">
                    {task.financialImpact >= 0 ? '+' : '−'}{formatHUF(Math.abs(task.financialImpact))}
                  </b>
                ) : null}
              </div>
              {task.summary ? (
                <p className="mt-1 text-[13px] leading-relaxed text-[#43546E]">{task.summary}</p>
              ) : null}
              <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-xs text-[#5A6B84]">
                {confidenceLabel(task.confidence) ? <span>{confidenceLabel(task.confidence)}</span> : null}
                {task.source ? <span>Forrás: {task.source}{task.sourceDate ? ` · ${formatDate(task.sourceDate)}` : ''}</span> : null}
                {task.status === 'snoozed' ? <span>Elhalasztva</span> : null}
              </p>
              {task.preparedAction?.label ? (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-[9px] bg-[#E3EEF9] px-2.5 py-1.5 text-xs font-bold text-[#0B3D6E]">
                  <Sparkles size={13} aria-hidden /> Előkészítve: {task.preparedAction.label}
                </p>
              ) : null}
              {canEdit ? (
                <div className="mt-3 grid grid-cols-3 gap-2 max-sm:grid-cols-1">
                  <Button type="button" size="sm" className="min-h-11 font-bold" disabled={busyTaskId === task.id} onClick={() => void act(task, 'approve')}>
                    <Check size={15} aria-hidden /> Jóváhagyom
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="min-h-11 font-bold" disabled={busyTaskId === task.id} onClick={() => void act(task, 'snooze')}>
                    <CalendarClock size={15} aria-hidden /> Nem most
                  </Button>
                  <Button type="button" size="sm" variant="ghost" className="min-h-11 font-bold text-[#5A6B84]" disabled={busyTaskId === task.id} onClick={() => void act(task, 'dismiss')}>
                    <X size={15} aria-hidden /> Elutasítom
                  </Button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#5A6B84]">Csak nézés: a döntéshez szerkesztési jog kell.</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {lastApproved && canEdit ? (
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-3 rounded-[12px] bg-[#E7F6EE] p-3.5" role="status">
          <p className="min-w-0 flex-1 text-[13px] font-semibold text-[#177A4C]">
            Jóváhagytad: {lastApproved.title}
          </p>
          <Button type="button" size="sm" variant="outline" className="min-h-11 shrink-0 font-bold" disabled={busyTaskId === lastApproved.id} onClick={() => void act(lastApproved, 'undo')}>
            <RotateCcw size={14} aria-hidden /> Visszavonás
          </Button>
        </div>
      ) : null}

      {overview && !forecast && !weather && !quota && tariffs.length === 0 ? (
        <p className="mt-3 rounded-[12px] bg-[#F7F9FC] p-3.5 text-[13px] leading-relaxed text-[#5A6B84]">
          Ehhez még nincs előrejelzés, időjárási értékelés vagy tarifa. Az ügynök a csatolt számla és a választott óra alapján számol, és nem keveri más ingatlan vagy személy adataival.
        </p>
      ) : null}

      {(forecast || weather || quota || tariffs.length > 0) ? (
        <details className="mt-3 border-t border-[#E8EEF6]">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-bold text-[#125E9F]">
            <CloudSun size={15} aria-hidden /> Miből számolt az ügynök? (előrejelzés, keret, időjárás, tarifa)
          </summary>
          <div className="flex flex-col gap-3 pb-2 text-[13px] leading-relaxed text-[#43546E]">
            {forecast ? (
              <div>
                <b className="text-[#13233B]">Várható számla:</b>{' '}
                {forecast.expectedAmount != null ? formatHUF(forecast.expectedAmount) : 'még nincs becslés'}
                {forecast.lowAmount != null && forecast.highAmount != null
                  ? ` (sáv: ${formatHUF(forecast.lowAmount)}–${formatHUF(forecast.highAmount)})`
                  : ''}
                {forecast.expectedConsumption != null
                  ? ` · várható fogyasztás ${forecast.expectedConsumption} ${forecast.unit ?? ''}`
                  : ''}
                {confidenceLabel(forecast.confidence) ? ` · ${confidenceLabel(forecast.confidence)}` : ''}
                {forecast.status && forecast.status !== 'ready'
                  ? ' · Még tanul: kevés csatolt számla van, ezért széles a sáv.'
                  : ''}
                {forecast.formula ? <span className="block text-xs text-[#5A6B84]">Képlet: {forecast.formula}</span> : null}
              </div>
            ) : null}
            {quota ? (
              <div>
                <b className="text-[#13233B]">Kedvezményes keret:</b>{' '}
                {quota.used != null && quota.limit != null
                  ? `${quota.used} / ${quota.limit} ${quota.unit ?? ''} felhasználva`
                  : 'még nincs adat'}
                {quota.remaining != null ? ` · ${quota.remaining} ${quota.unit ?? ''} maradt` : ''}
                {quota.exhaustionDate ? ` · várható kimerülés: ${formatDate(quota.exhaustionDate)}` : ''}
                {quota.status && quota.status !== 'ready' ? ' · Még tanul, kevés csatolt számla alapján.' : ''}
              </div>
            ) : null}
            {weather ? (
              <div>
                <b className="text-[#13233B]">Időjárás:</b>{' '}
                {weather.note ?? 'Nincs szöveges értékelés.'}
                {weather.heatingDegreeDays != null
                  ? ` Fűtési foknap: ${weather.heatingDegreeDays}${weather.previousHeatingDegreeDays != null ? ` (előző időszak: ${weather.previousHeatingDegreeDays})` : ''}.`
                  : ''}
                {weather.weatherAdjustedChangePercent != null
                  ? ` Időjárással korrigált változás: ${weather.weatherAdjustedChangePercent}%.`
                  : ''}
                <span className="block text-xs text-[#5A6B84]">
                  Forrás: {weather.source ?? 'nincs megadva'}
                  {weather.locationLabel ? ` · ${weather.locationLabel}` : ''}
                  {weather.checkedAt ? ` · ellenőrizve ${formatDate(weather.checkedAt)}` : ''}
                </span>
              </div>
            ) : null}
            {tariffs.map((tariff) => (
              <div key={String(tariff.id)}>
                <b className="text-[#13233B]">Tarifa:</b>{' '}
                {[tariff.tariffName, tariff.contractType, tariff.providerName].filter(Boolean).join(' · ') || 'Név nélkül'}
                {tariff.effectiveFrom ? ` · érvényes ${formatDate(tariff.effectiveFrom)}-tól` : ''}
                {tariff.effectiveTo ? ` ${formatDate(tariff.effectiveTo)}-ig` : ''}
                <span className="block text-xs text-[#5A6B84]">
                  Forrás: {tariff.sourceName ?? 'nincs megadva'}
                  {tariff.lastCheckedAt ? ` · ellenőrizve ${formatDate(tariff.lastCheckedAt)}` : ''}
                  {tariff.sourceUrl ? (
                    <>
                      {' · '}
                      <a href={tariff.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-[#125E9F] underline-offset-2 hover:underline">
                        Forrás megnyitása <ExternalLink size={11} aria-hidden />
                      </a>
                    </>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
