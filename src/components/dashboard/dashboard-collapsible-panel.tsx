'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { IconPod, SummaryHeader, type IconPodTone } from '@/components/design';

/**
 * Dashboard-only collapsible shells. Secondary panels start collapsed
 * (summary = title + total/status, tap to expand) so the decision
 * figures stay on top on mobile; the open/closed choice is remembered
 * for the browser session. Shared design components are untouched.
 */
function sessionKey(id: string): string {
  return `osszhang:dashboard-panel:${id}`;
}

function useSessionOpen(
  id: string,
  defaultOpen = false,
  collapseOnMobile = false,
): [boolean, () => void] {
  const [open, setOpen] = useState(defaultOpen && !collapseOnMobile);

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(sessionKey(id));
      if (stored !== null) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOpen(stored === '1');
      } else if (defaultOpen && collapseOnMobile) {
        // Secondary panels start open on desktop, collapsed (one
        // summary row) on mobile; an explicit tap is remembered.
        setOpen(!window.matchMedia('(max-width: 639px)').matches);
      }
    } catch {
      // Session storage unavailable (private mode): keep the default.
    }
  }, [id, defaultOpen, collapseOnMobile]);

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
  defaultOpen = false,
  collapseOnMobile = false,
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
  /** Main dashboard panels start open; only secondary detail collapses. */
  defaultOpen?: boolean;
  /** With defaultOpen: open on desktop, one summary row on mobile. */
  collapseOnMobile?: boolean;
}) {
  const [open, toggle] = useSessionOpen(id, defaultOpen, collapseOnMobile);
  const contentId = `dashboard-panel-${id}`;

  return (
    <section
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
        className="flex min-h-11 w-full min-w-0 items-center px-3.5 py-2.5 text-left hover:bg-[#EEF4FB] sm:px-[22px] sm:py-3"
      >
        <SummaryHeader
          icon={icon ? <IconPod icon={icon} tone={tone} size="sm" /> : undefined}
          title={title}
          pills={badge}
          amount={
            summary ? (
              <span className="whitespace-nowrap text-base font-extrabold leading-tight tabular-nums text-[#13233B]">
                {summary}
              </span>
            ) : undefined
          }
          open={open}
        />
      </button>
      {open ? (
        <div id={contentId} className="section-panel-body min-w-0 border-t border-[#D9E2EF] p-3.5 sm:p-5">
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
        'min-w-0 rounded-[10px] border px-4 max-sm:px-3',
        onDark ? 'border-white/35 bg-white/10 text-white' : 'border-border bg-card text-foreground',
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={contentId}
        className="flex min-h-11 w-full items-center text-left text-[13px] font-bold"
      >
        <SummaryHeader
          title={summary}
          titleClassName="text-[13px] text-inherit"
          open={open}
          chevronSize={16}
          chevronClassName={onDark ? 'text-white' : undefined}
        />
      </button>
      {open ? (
        <div
          id={contentId}
          className={classNames(
            'flex min-w-0 flex-col gap-2 pb-3 text-[13px] leading-relaxed [overflow-wrap:anywhere]',
            onDark
              ? 'text-[#D6E6F5] [&_strong]:text-white'
              : 'text-muted-foreground [&_strong]:text-foreground',
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
