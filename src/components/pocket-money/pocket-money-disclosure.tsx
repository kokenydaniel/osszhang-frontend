'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { IconPod, StatusPill, SummaryHeader, type IconPodTone } from '@/components/design';

/**
 * pocket-money-only progressive disclosure (shared design components untouched):
 * summary rows/cards and secondary panels start collapsed — title +
 * amount + status pill + chevron — and an explicit open/close choice is
 * remembered for the browser session.
 */
function sessionKey(id: string): string {
  return `osszhang:pocket-money-disclosure:${id}`;
}

export function useSessionOpen(id: string): [boolean, () => void, (open: boolean) => void] {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.sessionStorage.getItem(sessionKey(id)) === '1') setOpen(true);
    } catch {
      // Session storage unavailable (private mode): stay collapsed.
    }
  }, [id]);

  const set = useCallback(
    (next: boolean) => {
      setOpen(next);
      try {
        window.sessionStorage.setItem(sessionKey(id), next ? '1' : '0');
      } catch {
        // Non-fatal: the row still toggles for this render.
      }
    },
    [id],
  );

  const toggle = useCallback(() => set(!open), [open, set]);

  return [open, toggle, set];
}

/** Open-id set for a list of summary rows, remembered for the session. */
export function useSessionOpenIds(
  id: string,
): [ReadonlySet<number>, (rowId: number) => void, (next: ReadonlySet<number>) => void] {
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(sessionKey(id));
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOpenIds(new Set(JSON.parse(raw) as number[]));
      }
    } catch {
      // Session storage unavailable (private mode): stay collapsed.
    }
  }, [id]);

  const setAll = useCallback(
    (next: ReadonlySet<number>) => {
      setOpenIds(next);
      try {
        window.sessionStorage.setItem(sessionKey(id), JSON.stringify([...next]));
      } catch {
        // Non-fatal: rows still toggle for this render.
      }
    },
    [id],
  );

  const toggle = useCallback(
    (rowId: number) => {
      const next = new Set(openIds);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      setAll(next);
    },
    [openIds, setAll],
  );

  return [openIds, toggle, setAll];
}

export function DisclosureSection({
  id,
  title,
  summary,
  statusLabel,
  statusTone = 'primary',
  description,
  icon,
  tone = 'primary',
  action,
  children,
  className,
}: {
  /** Stable id for the session-remembered open state. */
  id: string;
  title: string;
  /** Amount shown while collapsed, e.g. "1 234 567 Ft". */
  summary?: ReactNode;
  statusLabel?: string;
  statusTone?: 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  /** Shown only when expanded, so the collapsed header stays one glance. */
  description?: string;
  icon?: LucideIcon;
  tone?: IconPodTone;
  /** Rendered at the top of the expanded content (never squeezes the header). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, toggle] = useSessionOpen(id);
  const contentId = `pocket-money-disclosure-${id}`;

  return (
    <section
      aria-label={title}
      className={classNames(
        'min-w-0 overflow-hidden rounded-[10px] border border-[#D9E2EF] bg-white',
        className,
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex min-h-11 w-full min-w-0 items-center px-4 py-3 text-left hover:bg-[#EEF4FB] max-sm:min-h-[56px] max-sm:px-3 max-sm:py-2.5 sm:px-[22px]"
      >
        <SummaryHeader
          icon={icon ? <IconPod icon={icon} tone={tone} size="sm" /> : undefined}
          title={title}
          pills={
            statusLabel ? <StatusPill status={statusTone}>{statusLabel}</StatusPill> : undefined
          }
          amount={
            summary ? <b className="text-[15px] text-[#13233B]">{summary}</b> : undefined
          }
          open={open}
        />
      </button>
      {open ? (
        <div id={contentId} className="min-w-0 border-t border-[#D9E2EF] p-4 max-sm:p-3 sm:p-[22px]">
          {description ? (
            <p className="mb-3 text-[13px] leading-relaxed text-[#5A6B84]">{description}</p>
          ) : null}
          {action ? <div className="mb-3 flex flex-wrap justify-end gap-2">{action}</div> : null}
          <div className="min-w-0">{children}</div>
        </div>
      ) : null}
    </section>
  );
}

/** Label/value rows for an insight panel folded into a DisclosureSection. */
export function DisclosureRows({
  rows,
}: {
  rows: { label: ReactNode; value: ReactNode; hint?: ReactNode; emphasis?: boolean }[];
}) {
  return (
    <dl className="flex min-w-0 flex-col divide-y divide-[#D9E2EF]">
      {rows.map((row, i) => (
        <div
          key={i}
          className="flex min-w-0 flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
        >
          <dt className="min-w-0 break-words text-[13px] leading-snug text-[#5A6B84]">
            {row.label}
            {row.hint ? (
              <span className="mt-0.5 block min-w-0 break-words text-xs leading-snug">
                {row.hint}
              </span>
            ) : null}
          </dt>
          <dd
            className={classNames(
              'min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-sm leading-snug tabular-nums text-[#13233B] sm:max-w-[55%] sm:text-right',
              row.emphasis ? 'font-bold' : 'font-semibold',
            )}
          >
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
