'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';
import { IconPod, type IconPodTone } from '@/components/design';
import { ChevronDown } from 'lucide-react';

/**
 * Business-only collapsible shell for secondary panels (VAT estimate,
 * channel mix). Panels start collapsed — header shows title + summary,
 * tap to expand — and the choice is remembered for the browser session,
 * mirroring the dashboard collapsible panels. The child is a full
 * InsightPanel/SectionPanel, so its own card chrome and header are
 * flattened here to avoid a card inside a card with a duplicated title;
 * pass the panel's description through so it still shows when expanded.
 */
function sessionKey(id: string): string {
  return `osszhang:business-panel:${id}`;
}

export function BusinessCollapsiblePanel({
  id,
  title,
  summary,
  description,
  icon,
  tone = 'info',
  badge,
  children,
  className,
}: {
  /** Stable id for the session-remembered open state. */
  id: string;
  title: string;
  /** Total or status shown while collapsed, e.g. "1 234 567 Ft". */
  summary?: ReactNode;
  /** Shown only when expanded, so the collapsed header stays one glance. */
  description?: string;
  icon?: LucideIcon;
  tone?: IconPodTone;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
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

  const contentId = `business-panel-${id}`;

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
        className="flex min-h-[56px] w-full min-w-0 items-center px-3.5 py-2.5 text-left sm:min-h-11 sm:px-4 sm:py-3 hover:bg-[#F4F2FE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/35 sm:px-[22px]"
      >
        <span className="flex w-full min-w-0 items-center gap-2.5">
          {icon ? <IconPod icon={icon} tone={tone} size="sm" /> : null}
          <span className="min-w-0 flex-1 truncate text-[15px] font-bold leading-tight text-[#211D33] sm:text-[17px]">
            {title}
          </span>
          {badge ? <span className="shrink-0 max-sm:hidden">{badge}</span> : null}
          {summary ? (
            <span className="shrink-0 whitespace-nowrap text-base font-extrabold leading-tight tabular-nums text-[#211D33]">
              {summary}
            </span>
          ) : null}
          <ChevronDown
            size={18}
            aria-hidden
            className={classNames('shrink-0 text-[#6E6A82] transition-transform', open && 'rotate-180')}
          />
        </span>
      </button>
      {open ? (
        <div id={contentId} className="min-w-0 border-t border-[#E6E3F2] p-3.5 sm:p-[22px]">
          {description ? (
            <p className="mb-3 text-[13px] leading-relaxed text-[#6E6A82]">{description}</p>
          ) : null}
          {/* Flatten the child panel's own card + header (see docblock). */}
          <div className="min-w-0 [&>section]:rounded-none [&>section]:border-0 [&>section]:p-0 [&_header]:hidden">
            {children}
          </div>
        </div>
      ) : null}
    </section>
  );
}
