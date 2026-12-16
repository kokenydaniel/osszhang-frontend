'use client';

import type { LucideIcon } from 'lucide-react';
import { MoreVertical, Trash2 } from 'lucide-react';
import classNames from 'classnames';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SAVINGS_INCLUDE_IN_SUMMARY_SWITCH } from './savings-ui';

export interface SavingsRowAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
}

/**
 * Shared ⋮ menu for compact savings rows: icon + text actions, the
 * include-in-summary switch, and destructive delete last behind a
 * separator. Readers get view actions only — no switch, no delete.
 */
export function SavingsRowActions({
  itemLabel,
  actions,
  counted,
  onCountedChange,
  onDelete,
  deleteLabel = 'Törlés',
  isReader,
}: {
  itemLabel: string;
  actions: SavingsRowAction[];
  counted?: boolean;
  onCountedChange?: (checked: boolean) => void;
  onDelete?: () => void;
  deleteLabel?: string;
  isReader: boolean;
}) {
  const showSwitch = !isReader && counted !== undefined && onCountedChange !== undefined;
  const showDelete = !isReader && onDelete !== undefined;
  if (actions.length === 0 && !showSwitch && !showDelete) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${itemLabel} műveletei`}
          title="Műveletek"
          onClick={(event) => event.stopPropagation()}
          className="inline-flex h-11 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#DCE6F2] bg-white text-[#0B3D6E] transition-colors hover:bg-[#E3EEF9] focus-visible:outline-3 focus-visible:outline-[#9CC8EE] sm:h-9 sm:w-9"
        >
          <MoreVertical size={18} aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-1rem)]">
        {actions.map((action) => (
          <DropdownMenuItem key={action.label} onSelect={action.onSelect}>
            <action.icon aria-hidden /> {action.label}
          </DropdownMenuItem>
        ))}
        {showSwitch ? (
          <>
            {actions.length > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem
              role="menuitemcheckbox"
              aria-checked={counted}
              onSelect={(event) => {
                event.preventDefault();
                onCountedChange(!counted);
              }}
              title={SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.title}
            >
              <span className="min-w-0 flex-1">{SAVINGS_INCLUDE_IN_SUMMARY_SWITCH.label}</span>
              <span
                aria-hidden
                className={classNames(
                  'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                  counted ? 'bg-[#1673C4]' : 'bg-[#B9D2EC]',
                )}
              >
                <span
                  className={classNames(
                    'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform',
                    counted && 'translate-x-5',
                  )}
                />
              </span>
            </DropdownMenuItem>
          </>
        ) : null}
        {showDelete ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden /> {deleteLabel}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
