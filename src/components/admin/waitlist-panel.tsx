'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, RefreshCw, X } from 'lucide-react';
import { PageCollapsibleSection } from '@/components/design/page-collapsible-section';
import { EmptyState } from '@/components/design/EmptyState';
import { StatusPill } from '@/components/design/StatusPill';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { adminClient } from '@/lib/api-client';
import { useNotificationStore } from '@/stores/useNotificationStore';
import {
  isWaitlistPending,
  normalizeWaitlist,
  waitlistStatusMeta,
} from '@/utils/security';
import type { WaitlistEntry } from '@/types/security';

type LoadState = 'loading' | 'ready' | 'unavailable' | 'error';
type PendingAction = { entry: WaitlistEntry; kind: 'approve' | 'reject' } | null;

function formatWhen(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('hu-HU');
}

/**
 * Registration waitlist for the platform admin. Collapsed by default with
 * the pending count in the summary row; approve/reject always ask first.
 * A 404 (backend not deployed yet) is shown honestly, not as an empty list.
 */
export function WaitlistPanel() {
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const addNotification = useNotificationStore((state) => state.addNotification);

  const refresh = useCallback(async () => {
    try {
      const [status, body] = await adminClient.listWaitlist();
      if (status === '200') {
        setEntries(normalizeWaitlist(body));
        setLoadState('ready');
      } else if (status === '404') {
        setLoadState('unavailable');
      } else {
        setLoadState('error');
      }
    } catch {
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load so the collapsed summary can show the pending count
    void refresh();
  }, [refresh]);

  const pendingCount = entries.filter(isWaitlistPending).length;

  const runAction = async () => {
    if (!pendingAction) return;
    const { entry, kind } = pendingAction;
    setBusyId(entry.id);
    try {
      const [status] =
        kind === 'approve'
          ? await adminClient.approveWaitlist(entry.id)
          : await adminClient.rejectWaitlist(entry.id);
      if (status === '200' || status === '201' || status === '202' || status === '204') {
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? { ...item, status: kind === 'approve' ? 'approved' : 'rejected' }
              : item,
          ),
        );
        addNotification(
          kind === 'approve'
            ? `${entry.name} jelentkezését jóváhagytad. Most már be tud lépni.`
            : `${entry.name} jelentkezését elutasítottad.`,
          'success',
        );
        setPendingAction(null);
        void refresh();
      } else {
        addNotification(
          status === '404'
            ? 'A várólista még nem érhető el a szerveren.'
            : 'A művelet nem sikerült. Próbáld újra.',
          'error',
        );
      }
    } catch {
      addNotification('A művelet nem sikerült. Próbáld újra.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageCollapsibleSection
        title="Várólista"
        description={
          loadState === 'ready'
            ? pendingCount > 0
              ? `${pendingCount} jelentkezés jóváhagyásra vár`
              : 'Nincs jóváhagyásra váró jelentkezés'
            : 'Új háztartások jelentkezései, jóváhagyással'
        }
        badge={
          loadState === 'ready' && pendingCount > 0
            ? `${pendingCount} várakozik`
            : undefined
        }
      >
        {loadState === 'loading' ? (
          <div className="flex items-center justify-center py-6" aria-label="Várólista betöltése">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : loadState === 'unavailable' ? (
          <EmptyState
            icon={Clock3}
            title="A várólista még nem érhető el"
            description="A szerver oldali része még nem éles. Amint elérhető lesz, itt jelennek meg a jelentkezések."
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
                <RefreshCw size={14} /> Újrapróbálom
              </Button>
            }
          />
        ) : loadState === 'error' ? (
          <EmptyState
            icon={Clock3}
            title="A várólistát nem sikerült betölteni"
            description="Ellenőrizd a kapcsolatot, majd próbáld újra."
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
                <RefreshCw size={14} /> Újrapróbálom
              </Button>
            }
          />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={Clock3}
            title="Üres a várólista"
            description="Még senki nem jelentkezett új háztartással."
          />
        ) : (
          <ul className="flex min-w-0 flex-col divide-y divide-[#E6E3F2]">
            {entries.map((entry) => {
              const meta = waitlistStatusMeta(entry.status);
              const pending = isWaitlistPending(entry);
              return (
                <li
                  key={entry.id}
                  className="flex min-w-0 flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#211D33]">
                        {entry.name}
                      </p>
                      <StatusPill status={meta.tone}>{meta.label}</StatusPill>
                    </div>
                    <p className="mt-0.5 break-all text-[13px] leading-snug text-[#6E6A82]">
                      {entry.email}
                    </p>
                    <p className="mt-0.5 break-words text-[13px] leading-snug text-[#6E6A82]">
                      Háztartás: {entry.householdName} · Jelentkezett:{' '}
                      {formatWhen(entry.createdAt)}
                    </p>
                  </div>
                  {pending ? (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        loading={busyId === entry.id}
                        disabled={busyId !== null}
                        onClick={() => setPendingAction({ entry, kind: 'approve' })}
                      >
                        <Check size={14} /> Jóváhagyás
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId !== null}
                        onClick={() => setPendingAction({ entry, kind: 'reject' })}
                      >
                        <X size={14} /> Elutasítás
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </PageCollapsibleSection>

      <ConfirmModal
        isOpen={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onConfirm={runAction}
        title={
          pendingAction?.kind === 'approve'
            ? 'Jelentkezés jóváhagyása'
            : 'Jelentkezés elutasítása'
        }
        message={
          pendingAction
            ? pendingAction.kind === 'approve'
              ? `Biztosan jóváhagyod ${pendingAction.entry.name} jelentkezését (${pendingAction.entry.householdName})? Ezután be tud lépni a megadott e-mail-címmel és jelszóval.`
              : `Biztosan elutasítod ${pendingAction.entry.name} jelentkezését (${pendingAction.entry.householdName})? Így nem fog tudni belépni.`
            : ''
        }
        confirmText={pendingAction?.kind === 'approve' ? 'Jóváhagyom' : 'Elutasítom'}
        type={pendingAction?.kind === 'approve' ? 'info' : 'danger'}
        confirmLoading={busyId !== null}
      />
    </>
  );
}
