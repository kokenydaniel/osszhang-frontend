'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshCw, ScrollText } from 'lucide-react';
import classNames from 'classnames';
import { PageCollapsibleSection } from '@/components/design/page-collapsible-section';
import { EmptyState } from '@/components/design/EmptyState';
import { Button } from '@/components/ui/button';
import { securityClient } from '@/lib/api-client';
import {
  AUDIT_CATEGORY_LABELS,
  auditCategory,
  auditWhatLabel,
  filterAuditLogs,
  normalizeAuditLogs,
  type AuditCategory,
} from '@/utils/security';
import type { AuditLogEntry } from '@/types/security';

type LoadState = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

const FILTERS: AuditCategory[] = ['all', 'budget', 'utilities', 'members', 'login', 'other'];

function formatWhen(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = date.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Ma ${time}`;
  if (date.toDateString() === yesterday.toDateString()) return `Tegnap ${time}`;
  return date.toLocaleString('hu-HU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Household audit log in Settings: who changed what, and when. Collapsed by
 * default and loaded lazily on first open, so it costs nothing until tapped
 * and a not-yet-deployed backend (404) is reported honestly.
 */
export function AuditLogPanel() {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [filter, setFilter] = useState<AuditCategory>('all');
  const loadedRef = useRef(false);

  const refresh = useCallback(async () => {
    setLoadState((prev) => (prev === 'ready' ? prev : 'loading'));
    try {
      const [status, body] = await securityClient.listAuditLogs();
      if (status === '200') {
        setEntries(normalizeAuditLogs(body));
        setLoadState('ready');
        loadedRef.current = true;
      } else if (status === '404') {
        setLoadState('unavailable');
      } else {
        setLoadState('error');
      }
    } catch {
      setLoadState('error');
    }
  }, []);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next && !loadedRef.current) {
      void refresh();
    }
  };

  const visibleFilters = useMemo(
    () =>
      FILTERS.filter(
        (category) =>
          category === 'all' ||
          entries.some((entry) => auditCategory(entry) === category),
      ),
    [entries],
  );
  const visible = useMemo(() => filterAuditLogs(entries, filter), [entries, filter]);

  return (
    <PageCollapsibleSection
      title="Napló"
      description="Ki, mit és mikor módosított a háztartásban"
      open={open}
      onOpenChange={handleOpenChange}
    >
      {loadState === 'loading' || loadState === 'idle' ? (
        <div className="flex items-center justify-center py-6" aria-label="Napló betöltése">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : loadState === 'unavailable' ? (
        <EmptyState
          icon={ScrollText}
          title="A napló még nem érhető el"
          description="A szerver oldali része még nem éles. Amint elérhető lesz, itt látszik majd, ki mit módosított."
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
              <RefreshCw size={14} /> Újrapróbálom
            </Button>
          }
        />
      ) : loadState === 'error' ? (
        <EmptyState
          icon={ScrollText}
          title="A naplót nem sikerült betölteni"
          description="Ellenőrizd a kapcsolatot, majd próbáld újra."
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
              <RefreshCw size={14} /> Újrapróbálom
            </Button>
          }
        />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="Még üres a napló"
          description="Ha valaki módosít valamit a háztartásban, itt fog látszódni, ki és mikor tette."
        />
      ) : (
        <div className="min-w-0">
          <div
            className="mb-1 flex min-w-0 flex-wrap gap-1.5"
            role="group"
            aria-label="Napló szűrése"
          >
            {visibleFilters.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={filter === category}
                onClick={() => setFilter(category)}
                className={classNames(
                  'inline-flex min-h-11 items-center rounded-full border px-3 text-[13px] font-bold leading-snug transition-colors sm:min-h-9',
                  filter === category
                    ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
                    : 'border-[#E6E3F2] bg-white text-[#211D33] hover:bg-[#F4F2FE]',
                )}
              >
                {AUDIT_CATEGORY_LABELS[category]}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6E6A82]">
              Ebben a csoportban nincs bejegyzés.
            </p>
          ) : (
            <ul className="flex min-w-0 flex-col divide-y divide-[#E6E3F2]">
              {visible.map((entry) => (
                <li key={entry.id} className="flex min-w-0 items-start gap-3 py-3 first:pt-2 last:pb-0">
                  <span
                    aria-hidden
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFEDFD] text-[13px] font-extrabold text-[#5748D6]"
                  >
                    {initials(entry.actorName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm leading-snug text-[#211D33]">
                      <span className="font-bold">{entry.actorName}</span>{' '}
                      {auditWhatLabel(entry)}
                    </p>
                    <p className="mt-0.5 text-[13px] leading-snug text-[#6E6A82]">
                      {AUDIT_CATEGORY_LABELS[auditCategory(entry)]} ·{' '}
                      {formatWhen(entry.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </PageCollapsibleSection>
  );
}
