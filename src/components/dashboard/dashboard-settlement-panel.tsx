'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, Eye, RefreshCw, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DashboardCollapsiblePanel } from './dashboard-collapsible-panel';
import { normalizeSettlements, sharingClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';
import type { SettlementBalance, SettlementHistoryEntry, SharingMode } from '@/types';
import {
  settlementBalanceLabel,
  shouldShowSettlementPanel,
  sortSettlementBalances,
  totalSettlementAmount,
} from '@/calculations/sharing';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import { isHouseholdReader, isPartialHouseholdUser } from '@/utils/household-role';

/**
 * Household settlement ("ki tartozik kinek") on the dashboard: daily-use
 * information, not a setting. The sharing rules stay in
 * Settings → Household. Fully shared households with nothing to settle
 * and no history see nothing here; otherwise the panel starts collapsed
 * with the total in its summary row.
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
  const [error, setError] = useState('');
  const [pendingSettlement, setPendingSettlement] = useState<SettlementBalance | null>(null);
  const [isSettling, setIsSettling] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [sharingRes, settlementsRes] = await Promise.all([
      sharingClient.getSharing(),
      sharingClient.getSettlements(),
    ]);
    if (sharingRes && sharingRes[0] === StatusCodes.Http200) {
      setMode(sharingRes[1].mode);
    }
    if (!settlementsRes || settlementsRes[0] !== StatusCodes.Http200) {
      setError('Az elszámolás betöltése nem sikerült.');
    } else {
      setError('');
      setBalances(sortSettlementBalances(settlementsRes[1].balances));
      setHistory(settlementsRes[1].history);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (isPartial) return;
    let cancelled = false;
    void (async () => {
      const [sharingRes, settlementsRes] = await Promise.all([
        sharingClient.getSharing(),
        sharingClient.getSettlements(),
      ]);
      if (cancelled) return;
      if (sharingRes && sharingRes[0] === StatusCodes.Http200) {
        setMode(sharingRes[1].mode);
      }
      if (!settlementsRes || settlementsRes[0] !== StatusCodes.Http200) {
        setError('Az elszámolás betöltése nem sikerült.');
      } else {
        setError('');
        setBalances(sortSettlementBalances(settlementsRes[1].balances));
        setHistory(settlementsRes[1].history);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [isPartial]);

  if (isPartial || loading) return null;

  const totalDebt = totalSettlementAmount(balances);
  if (!error && !shouldShowSettlementPanel(mode, totalDebt, history.length)) {
    return null;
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
      const fresh = normalizeSettlements(res[1]);
      if (fresh) {
        setError('');
        setBalances(sortSettlementBalances(fresh.balances));
        setHistory(fresh.history);
      } else {
        await load();
      }
    } finally {
      setIsSettling(false);
    }
  };

  return (
    <>
      <DashboardCollapsiblePanel
        id="settlement"
        defaultOpen
        title="Elszámolás"
        icon={Scale}
        summary={error ? 'Hiba' : totalDebt > 0 ? formatHUF(totalDebt) : 'Nincs tartozás'}
        description="Ki tartozik kinek a közös kiadásokból. A megosztás szabályait a Beállítások → Háztartás alatt állíthatod."
      >
        <div className="flex min-w-0 flex-col gap-3">
          {isReader ? (
            <p className="flex items-start gap-2 rounded-[8px] border border-[#E6E3F2] bg-[#F4F2FE] px-3 py-2.5 text-[13px] leading-relaxed text-[#211D33]">
              <Eye size={16} className="mt-0.5 shrink-0 text-[#5748D6]" aria-hidden />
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
          ) : balances.length === 0 ? (
            <p className="flex items-center gap-2 rounded-[8px] border border-[#BFE6D2] bg-[#E7F6EE] px-3 py-2.5 text-sm font-medium leading-relaxed text-[#177A4C]">
              <Check size={16} className="shrink-0" aria-hidden />
              Nincs rendezendő tartozás.
            </p>
          ) : (
            <>
              <p className="text-[13px] font-medium text-[#6E6A82]">
                Összesen rendezendő:{' '}
                <span className="whitespace-nowrap font-bold text-[#211D33]">
                  {formatHUF(totalDebt)}
                </span>
              </p>
              <ul className="flex min-w-0 flex-col gap-2">
                {balances.map((balance) => (
                  <li
                    key={`${balance.from_user_id}-${balance.to_user_id}`}
                    className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] px-3 py-2.5"
                  >
                    <p className="min-w-0 flex-1 break-words text-sm font-bold leading-snug text-[#211D33]">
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
          )}

          <div className="overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white">
            <button
              type="button"
              className="flex min-h-11 w-full min-w-0 items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-[#F4F2FE] sm:px-4"
              onClick={() => setHistoryOpen((open) => !open)}
              aria-expanded={historyOpen}
            >
              <span className="min-w-0 break-words text-sm font-bold text-[#211D33]">
                Korábbi rendezések
              </span>
              <span className="shrink-0 text-[13px] font-medium text-[#6E6A82]">
                {history.length === 0 ? 'Még nincs' : `${history.length} tétel`}
              </span>
            </button>
            {historyOpen ? (
              <div className="border-t border-[#E6E3F2] px-3 py-3 sm:px-4">
                {history.length === 0 ? (
                  <p className="text-sm leading-relaxed text-[#6E6A82]">
                    Amikor egy tartozást rendezettnek jelölsz, itt fog megjelenni.
                  </p>
                ) : (
                  <ul className="flex min-w-0 flex-col gap-2">
                    {history.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-[#E6E3F2] bg-white px-3 py-2.5"
                      >
                        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-snug text-[#211D33]">
                          <span className="min-w-0 break-words font-bold">{entry.from_name}</span>
                          <ArrowRight size={14} className="shrink-0 text-[#6E6A82]" aria-hidden />
                          <span className="min-w-0 break-words font-bold">{entry.to_name}</span>
                          {entry.created_at ? (
                            <span className="text-xs text-[#6E6A82]">
                              {formatDate(entry.created_at)}
                            </span>
                          ) : null}
                          {entry.note ? (
                            <span className="min-w-0 break-words text-xs text-[#6E6A82]">
                              {entry.note}
                            </span>
                          ) : null}
                        </p>
                        <span className="whitespace-nowrap text-sm font-bold text-[#211D33]">
                          {formatHUF(entry.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>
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
