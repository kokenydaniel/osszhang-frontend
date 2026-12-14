'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import classNames from 'classnames';
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react';
import { IconPod, type IconPodTone } from '@/components/design';

/**
 * Dashboard-only collapsible shells. Secondary panels start collapsed
 * (summary = title + total/status, tap to expand) so the decision
 * figures stay on top on mobile; the open/closed choice is remembered
 * for the browser session. Shared design components are untouched.
 */
function sessionKey(id: string): string {
  return `osszhang:dashboard-panel:${id}`;
}

function useSessionOpen(id: string): [boolean, () => void] {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.sessionStorage.getItem(sessionKey(id)) === '1') setOpen(true);
    } catch {
      // Session storage unavailable (private mode): stay collapsed.
    }
  }, [id]);

  const toggle = useCallback(() => {
    setOpen((current) => {
      const next = !current;
      try {
        window.sessionStorage.setItem(sessionKey(id), next ? '1' : '0');
      } catch {
        // Non-fatal: the panel still toggles for this render.
      }
      return next;
    });
  }, [id]);

  return [open, toggle];
}

export function DashboardCollapsiblePanel({
  id,
  title,
  summary,
  description,
  icon,
  tone = 'primary',
  badge,
  action,
  children,
  className,
}: {
  /** Stable id for the session-remembered open state. */
  id: string;
  title: string;
  /** Total or status shown while collapsed, e.g. "1 234 567 Ft" or "3 tétel". */
  summary?: ReactNode;
  /** Shown only when expanded, so the collapsed header stays one glance. */
  description?: string;
  icon?: LucideIcon;
  tone?: IconPodTone;
  badge?: ReactNode;
  /** Rendered at the top of the expanded content (never squeezes the header). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, toggle] = useSessionOpen(id);
  const contentId = `dashboard-panel-${id}`;

  return (
    <section
      className={classNames(
        'min-w-0 overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white',
        className,
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={contentId}
        className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-[#F4F2FE] sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-[22px]"
      >
        <span className="flex min-w-0 items-center gap-3">
          {icon ? <IconPod icon={icon} tone={tone} size="sm" /> : null}
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 break-words text-[17px] font-bold leading-tight text-[#211D33]">
              {title}
            </span>
            {badge}
          </span>
        </span>
        {summary ? (
          <span
            className={classNames(
              'col-span-2 min-w-0 break-words text-base font-extrabold leading-tight tabular-nums text-[#211D33] [overflow-wrap:anywhere] sm:col-span-1 sm:pl-0 sm:text-right',
              icon ? 'pl-11' : 'pl-0',
            )}
          >
            {summary}
          </span>
        ) : null}
        <span className="col-start-2 row-start-1 justify-self-end text-[#6E6A82] sm:col-start-3">
          {open ? <ChevronUp size={18} aria-hidden /> : <ChevronDown size={18} aria-hidden />}
        </span>
      </button>
      {open ? (
        <div id={contentId} className="min-w-0 border-t border-[#E6E3F2] p-4 sm:p-[22px]">
          {description ? (
            <p className="mb-3 text-[13px] leading-relaxed text-[#6E6A82]">{description}</p>
          ) : null}
          {action ? <div className="mb-3 flex flex-wrap justify-end gap-2">{action}</div> : null}
          <div className="min-w-0">{children}</div>
        </div>
      ) : null}
    </section>
  );
}

/** Explanatory text behind a tap, instead of always-on paragraphs. */
export function DashboardHowItWorks({
  id,
  summary = 'Hogyan jön ki?',
  variant = 'default',
  children,
}: {
  id: string;
  summary?: string;
  variant?: 'default' | 'onDark';
  children: ReactNode;
}) {
  const [open, toggle] = useSessionOpen(id);
  const contentId = `dashboard-how-${id}`;
  const onDark = variant === 'onDark';

  return (
    <div
      className={classNames(
        'min-w-0 rounded-[10px] border px-4',
        onDark ? 'border-white/35 bg-white/10 text-white' : 'border-border bg-card text-foreground',
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-[13px] font-bold"
      >
        <span className="min-w-0 break-words">{summary}</span>
        {open ? (
          <ChevronUp size={16} aria-hidden className="shrink-0" />
        ) : (
          <ChevronDown size={16} aria-hidden className="shrink-0" />
        )}
      </button>
      {open ? (
        <div
          id={contentId}
          className={classNames(
            'flex min-w-0 flex-col gap-2 pb-3 text-[13px] leading-relaxed [overflow-wrap:anywhere]',
            onDark
              ? 'text-[#E4E0FF] [&_strong]:text-white'
              : 'text-muted-foreground [&_strong]:text-foreground',
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
