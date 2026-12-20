'use client';

import React from 'react';
import classNames from 'classnames';
import { Check, Gauge, Paperclip, TriangleAlert } from 'lucide-react';

import { formatDate, formatHUF, hasSettlementDate } from '@/utils';
import {
  billPartnerSharePercent,
  utilitiesCalculations,
  type UtilitySplitLabels,
} from '@/calculations/utilities';
import { billShares, type SplitContext } from '@/calculations/utility-split';
import { defaultKeepBill } from '@/calculations/utility-duplicates';
import { utilitiesClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/design';
import type { UserProfile, UtilityBill } from '@/types';

interface DuplicateMergeModalProps {
  /** The two likely-duplicate bills, snapshot at open time. */
  pair: [UtilityBill, UtilityBill];
  utilitySplitEnabled: boolean;
  utilityLabels: UtilitySplitLabels;
  splitCtx: SplitContext;
  members: UserProfile[];
  /** Meter display label per meter id, when known. */
  meterLabels?: Record<number, string>;
  onClose: () => void;
  /** Refresh the bill list after a merge or its undo. */
  onRefresh: () => void;
}

type MergeState =
  | { kind: 'choose' }
  | { kind: 'merged'; keptBill: UtilityBill; mergeId: number | string }
  | { kind: 'undone' };

/**
 * Merge two likely-duplicate bills into one. Nothing is deleted until
 * the explicit „Egyesítem, a másikat törlöm” confirmation; afterwards
 * the success state offers „Visszavonás” (the notification system has
 * no action buttons, so undo lives here).
 */
export function DuplicateMergeModal({
  pair,
  utilitySplitEnabled,
  utilityLabels,
  splitCtx,
  members,
  meterLabels,
  onClose,
  onRefresh,
}: DuplicateMergeModalProps) {
  const [keepId, setKeepId] = React.useState<number>(() => defaultKeepBill(pair[0], pair[1]).id);
  const [state, setState] = React.useState<MergeState>({ kind: 'choose' });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const errorRef = React.useRef<HTMLParagraphElement | null>(null);

  // A failed merge must never look like a silent no-op: bring the
  // Hungarian error into view inside the (scrollable) modal.
  React.useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      errorRef.current?.focus({ preventScroll: true });
    }
  }, [error]);

  const keepBill = pair.find((bill) => bill.id === keepId) ?? pair[0];
  const otherBill = pair.find((bill) => bill.id !== keepBill.id) ?? pair[1];

  const distributionLabel = (bill: UtilityBill): string => {
    if (utilitySplitEnabled) {
      const shares = billShares(bill, splitCtx);
      if (shares.length > 0) {
        return shares.map((share) => `${share.name} ${share.percent}%`).join(' · ');
      }
    }
    return utilitiesCalculations.splitRuleLabel(
      bill.splitRule,
      utilityLabels.onHouseholdSide,
      billPartnerSharePercent(bill),
    );
  };

  const paymentLabel = (bill: UtilityBill): string => {
    const payer = utilitiesCalculations.resolvePayerName(bill, members, utilityLabels);
    if (hasSettlementDate(bill.paidDate)) {
      return payer
        ? `Kifizetve: ${formatDate(bill.paidDate as string)} · ${payer} fizette`
        : `Kifizetve: ${formatDate(bill.paidDate as string)} · fizető nincs rögzítve`;
    }
    return payer
      ? `Még nincs kifizetve · fizető rögzítve: ${payer}`
      : 'Még nincs kifizetve';
  };

  const merge = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await utilitiesClient.mergeDuplicate(keepBill.id, otherBill.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? 'Az egyesítés nem sikerült. Mindkét tétel megmaradt.');
      return;
    }
    setState({ kind: 'merged', keptBill: res.result.bill, mergeId: res.result.mergeId });
    onRefresh();
  };

  const undo = async () => {
    if (busy || state.kind !== 'merged') return;
    setBusy(true);
    setError(null);
    const res = await utilitiesClient.undoDuplicateMerge(state.mergeId);
    setBusy(false);
    if (!res.ok) {
      setError(res.message ?? 'A visszavonás nem sikerült.');
      return;
    }
    setState({ kind: 'undone' });
    onRefresh();
  };

  const documentLabel = (bill: UtilityBill): string => {
    const count = bill.documentCount ?? (bill.documentExtractionId != null ? 1 : 0);
    if (count > 1) return `${count} számladokumentum csatolva`;
    if (count === 1) return 'Számladokumentum csatolva';
    return 'Nincs dokumentum';
  };

  const billCard = (bill: UtilityBill) => {
    const selected = bill.id === keepBill.id;
    const documentCount = bill.documentCount ?? (bill.documentExtractionId != null ? 1 : 0);
    const meterLabel = bill.meterId != null ? meterLabels?.[bill.meterId] : undefined;
    return (
      <label
        key={bill.id}
        className={classNames(
          'flex min-h-11 w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-[10px] border px-3 py-3 transition-colors',
          selected
            ? 'border-[#1673C4] bg-[#E3EEF9]'
            : 'border-[#D9E2EF] bg-white hover:bg-[#F2F7FC]',
          busy && 'pointer-events-none opacity-60',
        )}
      >
        <input
          type="radio"
          name="duplicate-keep"
          value={bill.id}
          checked={selected}
          disabled={busy}
          onChange={() => setKeepId(bill.id)}
          className="mt-1 h-4 w-4 shrink-0 accent-[#1673C4]"
          aria-label={`${bill.type}, határidő ${formatDate(bill.dueDate)}: ezt tartom meg`}
        />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <b className="min-w-0 break-words text-[15px] leading-tight text-[#13233B]">{bill.type}</b>
            <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
              {formatHUF(bill.total)}
            </b>
            {selected ? <StatusPill status="primary">Ezt tartom meg</StatusPill> : null}
          </span>
          <span className="mt-1 block break-words text-[13px] leading-relaxed text-[#40596F]">
            Határidő: <b className="text-[#13233B]">{formatDate(bill.dueDate)}</b>
            {bill.periodStart || bill.periodEnd ? (
              <>
                {' · Időszak: '}
                <b className="text-[#13233B]">
                  {bill.periodStart ? formatDate(bill.periodStart) : '…'}
                  {' – '}
                  {bill.periodEnd ? formatDate(bill.periodEnd) : '…'}
                </b>
              </>
            ) : null}
            <br />
            {paymentLabel(bill)}
            <br />
            Megosztás: <b className="text-[#13233B]">{distributionLabel(bill)}</b>
          </span>
          <span className="mt-2 flex min-w-0 flex-wrap gap-1.5">
            <span
              className={classNames(
                'inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold leading-tight',
                documentCount > 0
                  ? 'bg-[#E4F4EA] text-[#137A4C]'
                  : 'bg-[#EEF2F7] text-[#5A6B84]',
              )}
            >
              <Paperclip size={12} aria-hidden className="shrink-0" />
              <span className="min-w-0 break-words">
                {documentLabel(bill)}
              </span>
            </span>
            <span
              className={classNames(
                'inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold leading-tight',
                bill.meterId != null
                  ? 'bg-[#E4F4EA] text-[#137A4C]'
                  : 'bg-[#EEF2F7] text-[#5A6B84]',
              )}
            >
              <Gauge size={12} aria-hidden className="shrink-0" />
              <span className="min-w-0 break-words">
                {bill.meterId != null
                  ? meterLabel
                    ? `Óra csatolva: ${meterLabel}`
                    : 'Óra csatolva'
                  : 'Nincs óra'}
              </span>
            </span>
          </span>
        </span>
      </label>
    );
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      dismissible={!busy}
      title="Lehetséges duplikáció egyesítése"
      description="Ugyanaz a név és összeg szerepel kétszer ebben a hónapban. Válaszd ki, melyik tétel maradjon meg."
      icon={<TriangleAlert size={18} aria-hidden />}
      size="md"
    >
      {state.kind === 'choose' ? (
        <div className="flex min-w-0 flex-col gap-3.5">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-semibold text-[#13233B]">
              Melyik tétel maradjon meg?
            </legend>
            {pair.map(billCard)}
          </fieldset>
          <p className="break-words rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-3 text-[13px] leading-relaxed text-[#40596F]">
            A(z){' '}
            <b className="text-[#13233B]">
              {keepBill.type} · {formatHUF(keepBill.total)} · határidő {formatDate(keepBill.dueDate)}
            </b>{' '}
            tétel marad meg. A kifizetés, a fizető, a megosztás, a csatolt dokumentumok és az óra
            megmaradnak; ami a megtartott tételnél hiányzik, azt a másik tételből pótoljuk. A másik
            tétel ({otherBill.type} · {formatHUF(otherBill.total)} · határidő{' '}
            {formatDate(otherBill.dueDate)}) csak az „Egyesítem, a másikat törlöm” gombbal
            törlődik, és az egyesítés utána visszavonható.
          </p>
          {error ? (
            <p ref={errorRef} tabIndex={-1} role="alert" aria-live="assertive" className="break-words rounded-[10px] bg-[#FDEBEC] p-3 text-[13px] font-semibold leading-relaxed text-[#B42332]">
              {error}
            </p>
          ) : null}
          <div className="grid w-full grid-cols-1 gap-2 border-t border-[#D9E2EF] pt-4 min-[420px]:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full"
              disabled={busy}
              onClick={onClose}
            >
              Mégse
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11 w-full"
              loading={busy}
              onClick={() => void merge()}
            >
              Egyesítem, a másikat törlöm
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-3.5">
          <p className="flex min-w-0 items-start gap-2 break-words rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-3 text-[13.5px] leading-relaxed text-[#40596F]">
            <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-[#137A4C]" />
            <span className="min-w-0">
              {state.kind === 'merged' ? (
                <>
                  Egyesítve. A(z){' '}
                  <b className="text-[#13233B]">
                    {state.keptBill.type} · {formatHUF(state.keptBill.total)} · határidő{' '}
                    {formatDate(state.keptBill.dueDate)}
                  </b>{' '}
                  tétel maradt meg, a másik törölve. Ha mégsem ugyanaz a számla volt, vond vissza
                  az egyesítést.
                </>
              ) : (
                <>Egyesítés visszavonva. Mindkét tétel újra szerepel a listában.</>
              )}
            </span>
          </p>
          {error ? (
            <p ref={errorRef} tabIndex={-1} role="alert" aria-live="assertive" className="break-words rounded-[10px] bg-[#FDEBEC] p-3 text-[13px] font-semibold leading-relaxed text-[#B42332]">
              {error}
            </p>
          ) : null}
          <div className="grid w-full grid-cols-1 gap-2 border-t border-[#D9E2EF] pt-4 min-[420px]:grid-cols-2">
            {state.kind === 'merged' ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full font-bold"
                loading={busy}
                onClick={() => void undo()}
              >
                Visszavonás
              </Button>
            ) : null}
            <Button
              type="button"
              className={classNames(
                'min-h-11 w-full',
                state.kind === 'undone' && 'min-[420px]:col-span-2',
              )}
              disabled={busy}
              onClick={onClose}
            >
              Bezárás
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
