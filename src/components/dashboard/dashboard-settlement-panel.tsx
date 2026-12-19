'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Eye, Receipt, RefreshCw, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { sharingClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';
import { MONTH_NAMES } from '@/types';
import type {
  SettlementBalance,
  SettlementHistoryEntry,
  SharingMode,
  UtilitySplitSettlement,
} from '@/types';
import {
  emptyUtilitySplit,
  hasOpenUtilitySplit,
  settlementBalanceLabel,
  shouldShowSettlementPanel,
  sortSettlementBalances,
  totalSettlementAmount,
  utilitySplitBalanceLabel,
  utilityHouseholdSideName,
  utilitySplitMonthLabel,
  utilitySplitTransfers,
  utilityTransferLabel,
} from '@/calculations/sharing';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import { isHouseholdReader, isPartialHouseholdUser } from '@/utils/household-role';

/**
 * Household settlement ("ki tartozik kinek") on the dashboard: daily-use
 * information, not a setting. The sharing rules stay in
 * Settings → Household. Two separate debts can show here, never mixed
 * into one total: the kassza balances (settled here with "Rendezve")
 * and the open utility ("rezsi") split, which is settled on the
 * utilities page — recording it as a kassza settlement would
 * double-count. Fully shared households see the panel only when one
 * of the two is open (or there is kassza history). A partial
 * participant, if this ever renders for them, sees only the rezsi
 * part: the backend returns their kassza balances/history empty.
 */
export function DashboardSettlementPanel() {
  const user = useAuthStore((s) => s.user);
  const { addNotification } = useNotificationStore();
  const isReader = isHouseholdReader(user);
  const isPartial = isPartialHouseholdUser(user);

  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<SharingMode>('fully_shared');
  const [balances, setBalances] = useState<SettlementBalance[]>([]);
  const [history, setHistory] = useState<SettlementHistoryEntry[]>([]);
  const [utilitySplit, setUtilitySplit] = useState<UtilitySplitSettlement>(emptyUtilitySplit);
  const [error, setError] = useState('');
  const [pendingSettlement, setPendingSettlement] = useState<SettlementBalance | null>(null);
  const [isSettling, setIsSettling] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [utilityMonthsOpen, setUtilityMonthsOpen] = useState(false);

  // Partial participants have no kassza: only their rezsi balance
  // comes back, so don't ask for the sharing settings at all.
  const fetchResults = useCallback(
    () =>
      Promise.all([
        isPartial ? Promise.resolve(null) : sharingClient.getSharing(),
        sharingClient.getSettlements(),
      ]),
    [isPartial],
  );

  const applyResults = useCallback(
    (
      sharingRes: Awaited<ReturnType<typeof sharingClient.getSharing>> | null,
      settlementsRes: Awaited<ReturnType<typeof sharingClient.getSettlements>>,
    ) => {
      if (sharingRes && sharingRes[0] === StatusCodes.Http200) {
        setMode(sharingRes[1].mode);
      }
      if (!settlementsRes || settlementsRes[0] !== StatusCodes.Http200) {
        setError('Az elszámolás betöltése nem sikerült.');
      } else {
        setError('');
        setBalances(sortSettlementBalances(settlementsRes[1].balances));
        setHistory(settlementsRes[1].history);
        setUtilitySplit(settlementsRes[1].utility_split);
      }
      setLoading(false);
    },
    [],
  );

  // Refresh (retry, after settling) keeps the panel on screen instead
  // of flipping back to the loading state.
  const load = useCallback(async () => {
    const [sharingRes, settlementsRes] = await fetchResults();
    applyResults(sharingRes, settlementsRes);
  }, [fetchResults, applyResults]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [sharingRes, settlementsRes] = await fetchResults();
      if (!cancelled) applyResults(sharingRes, settlementsRes);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchResults, applyResults]);

  if (loading) return null;

  const totalDebt = totalSettlementAmount(balances);
  // Multi-participant transfers replace the single partner line;
  // a partial viewer only sees transfers they take part in.
  const utilityTransfers = utilitySplitTransfers(utilitySplit, {
    viewerId: user?.id != null ? Number(user.id) : null,
    isPartial,
  });
  const utilityOpen =
    hasOpenUtilitySplit(utilitySplit) &&
    (!isPartial ||
      utilityTransfers.length > 0 ||
      utilitySplitTransfers(utilitySplit).length === 0);
  const utilityLabel = utilitySplitBalanceLabel(utilitySplit, formatHUF);
  const utilityTransferTotal = utilityTransfers.reduce((sum, t) => sum + t.amount, 0);
  // The kassza part only exists for full members with something to
  // show; a fully shared household with just a rezsi debt (and a
  // partial participant) sees the rezsi part alone.
  const showKassza =
    !isPartial && (mode !== 'fully_shared' || balances.length > 0 || history.length > 0);

  if (!error) {
    if (isPartial ? !utilityOpen : !shouldShowSettlementPanel(mode, totalDebt, history.length, utilityOpen)) {
      return null;
    }
  }

  const handleSettle = async () => {
    if (!pendingSettlement || isReader || isSettling) return;
    setIsSettling(true);
    try {
      const res = await sharingClient.createSettlement({
        fromUserId: pendingSettlement.from_user_id,
        toUserId: pendingSettlement.to_user_id,
        amount: pendingSettlement.amount,
      });
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        addNotification('A rendezés mentése nem sikerült.', 'error');
        return;
      }
      addNotification('Tartozás rendezve.', 'success');
      setPendingSettlement(null);
      // Re-read instead of trusting the POST echo: it may not carry
      // the utility split, and the rezsi row must not vanish.
      await load();
    } finally {
      setIsSettling(false);
    }
  };

  const summaryParts: string[] = [];
  if (showKassza) {
    summaryParts.push(
      utilityOpen
        ? `Kassza: ${formatHUF(totalDebt)}`
        : totalDebt > 0
          ? formatHUF(totalDebt)
          : 'Nincs tartozás',
    );
  }
  if (utilityOpen) {
    summaryParts.push(
      utilityTransfers.length > 0
        ? `Rezsi: ${formatHUF(utilityTransferTotal)}`
        : utilitySplit.total_net_amount !== 0
          ? `Rezsi: ${formatHUF(Math.abs(utilitySplit.total_net_amount))}`
          : 'Rezsi: nyitott hónap',
    );
  }

  return (
    <>
      <DashboardCollapsiblePanel
        id="settlement"
        defaultOpen
        title="Elszámolás"
        icon={Scale}
        summary={error ? 'Hiba' : summaryParts.join(' · ') || 'Nincs tartozás'}
        description={
          showKassza
            ? 'Ki tartozik kinek a közös kiadásokból. A megosztás szabályait a Beállítások → Háztartás alatt állíthatod.'
            : 'A rezsi megosztás nyitott egyenlege. Rendezni a Rezsi oldalon tudod.'
        }
      >
        <div className="flex min-w-0 flex-col gap-3">
          {isReader && showKassza ? (
            <p className="flex items-start gap-2 rounded-[8px] border border-[#D9E2EF] bg-[#EEF4FB] px-3 py-2.5 text-[13px] leading-relaxed text-[#13233B]">
              <Eye size={16} className="mt-0.5 shrink-0 text-[#125E9F]" aria-hidden />
              <span className="min-w-0">
                Csak néző vagy: az elszámolást megnézheted, de rendezni nem tudod.
              </span>
            </p>
          ) : null}

          {error ? (
            <div className="flex min-w-0 flex-col gap-2">
              <p
                role="alert"
                className="rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm leading-relaxed text-destructive"
              >
                {error}
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full sm:w-auto sm:self-start"
                onClick={() => void load()}
              >
                <RefreshCw size={14} aria-hidden /> Újrapróbálom
              </Button>
            </div>
          ) : (
            <>
              {showKassza ? (
                balances.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-[8px] border border-[#BFE6D2] bg-[#E7F6EE] px-3 py-2.5 text-sm font-medium leading-relaxed text-[#177A4C]">
                    <Check size={16} className="shrink-0" aria-hidden />
                    {utilityOpen ? 'Kasszában nincs rendezendő tartozás.' : 'Nincs rendezendő tartozás.'}
                  </p>
                ) : (
                  <>
                    <p className="text-[13px] font-medium text-[#5A6B84]">
                      {utilityOpen ? 'Kassza összesen rendezendő:' : 'Összesen rendezendő:'}{' '}
                      <span className="whitespace-nowrap font-bold text-[#13233B]">
                        {formatHUF(totalDebt)}
                      </span>
                    </p>
                    <ul className="flex min-w-0 flex-col gap-2">
                      {balances.map((balance) => (
                        <li
                          key={`${balance.from_user_id}-${balance.to_user_id}`}
                          className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] px-3 py-2.5"
                        >
                          <p className="min-w-0 flex-1 break-words text-sm font-bold leading-snug text-[#13233B]">
                            {settlementBalanceLabel(balance, formatHUF)}
                          </p>
                          <Button
                            type="button"
                            variant="secondary"
                            className="min-h-11 shrink-0"
                            disabled={isReader || isSettling}
                            aria-label={`${settlementBalanceLabel(balance, formatHUF)} — rendezve jelölése`}
                            onClick={() => setPendingSettlement(balance)}
                          >
                            <Check size={14} aria-hidden /> Rendezve
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </>
                )
              ) : null}

              {utilityOpen && (utilityTransfers.length > 0 || utilityLabel) ? (
                <div className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] px-3 py-2.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                    {utilityTransfers.length > 0 ? (
                      <div className="min-w-0 flex-1">
                        <p className="flex min-w-0 items-start gap-2 text-sm font-bold leading-snug text-[#13233B]">
                          <Receipt size={16} className="mt-0.5 shrink-0 text-[#125E9F]" aria-hidden />
                          <span className="min-w-0">
                            Rezsi rendezendő: {formatHUF(utilityTransferTotal)}
                          </span>
                        </p>
                        <ul className="mt-1.5 flex min-w-0 flex-col gap-1 pl-6">
                          {utilityTransfers.map((transfer) => (
                            <li
                              key={`${transfer.fromName}-${transfer.toName}`}
                              className="min-w-0 break-words text-sm leading-snug text-[#40596F]"
                            >
                              {utilityTransferLabel(transfer, formatHUF)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="flex min-w-0 flex-1 items-start gap-2 break-words text-sm font-bold leading-snug text-[#13233B]">
                        <Receipt size={16} className="mt-0.5 shrink-0 text-[#125E9F]" aria-hidden />
                        <span className="min-w-0">{utilityLabel}</span>
                      </p>
                    )}
                    <Link
                      href="/rezsi-es-kozmuvek?view=bills"
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[8px] bg-[#E3EEF9] px-3 text-sm font-bold text-[#125E9F] hover:bg-[#C9DDF2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35"
                    >
                      Rezsi elszámolás
                      <ArrowRight size={14} aria-hidden />
                    </Link>
                  </div>
                  {utilitySplit.open_months.length > 0 ? (
                    <div className="overflow-hidden rounded-[8px] border border-[#D9E2EF] bg-white">
                      <button
                        type="button"
                        className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-[#EEF4FB]"
                        onClick={() => setUtilityMonthsOpen((open) => !open)}
                        aria-expanded={utilityMonthsOpen}
                      >
                        <span className="min-w-0 break-words text-[13px] font-bold text-[#13233B]">
                          Nyitott hónapok
                        </span>
                        <span className="shrink-0 text-[13px] font-medium text-[#5A6B84]">
                          {utilitySplit.open_months.length} hónap
                        </span>
                      </button>
                      {utilityMonthsOpen ? (
                        <ul className="flex min-w-0 flex-col gap-2 border-t border-[#D9E2EF] px-3 py-3">
                          {utilitySplit.open_months.map((month) => (
                            <li
                              key={`${month.year}-${month.month}`}
                              className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm leading-snug text-[#13233B]"
                            >
                              <span className="shrink-0 font-bold">
                                {month.year}. {MONTH_NAMES[month.month] ?? month.month}
                              </span>
                              <span className="min-w-0 flex-1 break-words text-[#5A6B84]">
                                {utilitySplitMonthLabel(
                                  month,
                                  utilitySplit.partner?.name ?? 'Partner',
                                  formatHUF,
                                  utilityHouseholdSideName(utilitySplit),
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          )}

          {showKassza && !error ? (
            <div className="overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white">
              <button
                type="button"
                className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-[#EEF4FB] sm:px-4"
                onClick={() => setHistoryOpen((open) => !open)}
                aria-expanded={historyOpen}
              >
                <span className="min-w-0 break-words text-sm font-bold text-[#13233B]">
                  Korábbi rendezések
                </span>
                <span className="shrink-0 text-[13px] font-medium text-[#5A6B84]">
                  {history.length === 0 ? 'Még nincs' : `${history.length} tétel`}
                </span>
              </button>
              {historyOpen ? (
                <div className="border-t border-[#D9E2EF] px-3 py-3 sm:px-4">
                  {history.length === 0 ? (
                    <p className="text-sm leading-relaxed text-[#5A6B84]">
                      Amikor egy tartozást rendezettnek jelölsz, itt fog megjelenni.
                    </p>
                  ) : (
                    <ul className="flex min-w-0 flex-col gap-2">
                      {history.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-[#D9E2EF] bg-white px-3 py-2.5"
                        >
                          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-snug text-[#13233B]">
                            <span className="min-w-0 break-words font-bold">{entry.from_name}</span>
                            <ArrowRight size={14} className="shrink-0 text-[#5A6B84]" aria-hidden />
                            <span className="min-w-0 break-words font-bold">{entry.to_name}</span>
                            {entry.created_at ? (
                              <span className="text-xs text-[#5A6B84]">
                                {formatDate(entry.created_at)}
                              </span>
                            ) : null}
                            {entry.note ? (
                              <span className="min-w-0 break-words text-xs text-[#5A6B84]">
                                {entry.note}
                              </span>
                            ) : null}
                          </p>
                          <span className="whitespace-nowrap text-sm font-bold text-[#13233B]">
                            {formatHUF(entry.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </DashboardCollapsiblePanel>

      <ConfirmModal
        isOpen={pendingSettlement !== null}
        onClose={() => {
          if (!isSettling) setPendingSettlement(null);
        }}
        onConfirm={() => void handleSettle()}
        confirmLoading={isSettling}
        type="info"
        title="Tartozás rendezése"
        message={
          pendingSettlement
            ? `${settlementBalanceLabel(pendingSettlement, formatHUF)}. Biztosan rendeztétek ezt az összeget?`
            : ''
        }
        confirmText="Rendezve"
      />
    </>
  );
}
