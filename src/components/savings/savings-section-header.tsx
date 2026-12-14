'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { IconPod, StatusPill, type IconPodTone } from '@/components/design';

/**
 * Collapsible savings list section: collapsed by default (mobile +
 * desktop), summary is title + total + status only; the card grid opens
 * on tap. An explicit choice is remembered for the session. The section
 * action (e.g. add) stays visible next to the summary.
 */
export function SavingsCollapsibleSection({
  icon,
  tone = 'primary',
  title,
  description,
  totalLabel,
  action,
  children,
}: {
  icon: LucideIcon;
  tone?: IconPodTone;
  title: string;
  description: string;
  totalLabel?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const storageKey = `savings-section-v1:${title}`;
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    setOpen((prev) => {
      try {
        sessionStorage.setItem(storageKey, prev ? '0' : '1');
      } catch {
        /* session only */
      }
      return !prev;
    });
  };

  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={toggle}
          className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-left"
        >
          <IconPod icon={icon} tone={tone} />
          <span className="min-w-0 break-words text-[17px] font-bold leading-tight text-[#211D33]">
            {title}
          </span>
          <StatusPill status="primary">{description}</StatusPill>
          {totalLabel ? (
            <b className="shrink-0 whitespace-nowrap tabular-nums text-[#211D33]">
              {totalLabel}
            </b>
          ) : null}
          <ChevronDown
            size={18}
            aria-hidden
            className={classNames(
              'shrink-0 text-[#6E6A82] transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
        {action ? (
          <div className="flex max-w-full flex-wrap items-center gap-2 [&_button]:min-h-11">
            {action}
          </div>
        ) : null}
      </header>
      {open ? children : null}
    </section>
  );
}
