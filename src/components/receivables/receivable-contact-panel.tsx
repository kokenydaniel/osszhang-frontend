'use client';

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  HandCoins,
  Pencil,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import classNames from 'classnames';
import { sortByEntryDateDesc } from '@/utils';
import { formatDate } from '@/utils/dates';
import { Button } from '@/components/ui/button';
import { IconPod, ProgressBar, StatusPill, type IconPodTone } from '@/components/design';
import {
  RECEIVABLE_ENTRY_TYPE_LABELS,
  RECEIVABLE_SOURCE_LABELS,
} from '@/config/receivables';
import { receivablesCalculations } from '@/calculations/receivables';
import type { ReceivableContact, ReceivableEntry } from '@/types/receivables';
import type { ReceivableEntryType } from '@/config/receivables';
import { useSessionOpen } from './receivables-disclosure';

type ReceivableContactPanelProps = {
  contact: ReceivableContact;
  canEdit: boolean;
  onEditContact: () => void;
  onDeleteContact: () => void;
  onAddEntry: (type: ReceivableEntryType) => void;
  onEditEntry: (entry: ReceivableEntry) => void;
  onDeleteEntry: (entry: ReceivableEntry) => void;
};

const ENTRY_TONES: Record<ReceivableEntryType, IconPodTone> = {
  lent: 'warning',
  repaid: 'success',
};

export function ReceivableContactPanel({
  contact,
  canEdit,
  onEditContact,
  onDeleteContact,
  onAddEntry,
  onEditEntry,
  onDeleteEntry,
}: ReceivableContactPanelProps) {
  // Compact summary row by default; explicit opens are session-remembered.
  const [expanded, toggleExpanded] = useSessionOpen(`contact-${contact.id}`);
  const repaidShare = receivablesCalculations.repaidShare(contact);
  const entries = sortByEntryDateDesc(contact.entries, (entry) => entry.entryDate, (entry) => entry.id);

  return (
    <article className="overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white">
      <button
        type="button"
        className="flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 p-4 text-left hover:bg-[#F4F2FE] max-sm:min-h-[64px] max-sm:flex-nowrap max-sm:px-3 max-sm:py-2.5 sm:px-[22px]"
        onClick={toggleExpanded}
        aria-expanded={expanded}
        aria-label={`${contact.name} részleteinek ${expanded ? 'összecsukása' : 'megnyitása'}`}
      >
        <IconPod icon={contact.isSettled ? HandCoins : UserRound} tone={contact.isSettled ? 'success' : 'primary'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold text-[#211D33]">{contact.name}</span>
          <span className="hidden text-xs tabular-nums text-[#6E6A82] max-sm:block">
            {contact.isSettled
              ? 'Rendezve'
              : `visszakapva ${Math.round(repaidShare)}% · ${contact.entries.length} tétel`}
          </span>
        </span>
        <span className="max-sm:hidden">
          <StatusPill status={contact.isSettled ? 'success' : 'warning'} dot>
            {contact.isSettled ? 'Rendezve' : 'Nyitott'}
          </StatusPill>
        </span>
        <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#211D33]">
          {receivablesCalculations.formatMoney(contact.outstanding, 'HUF')}
        </b>
        <ChevronDown
          size={16}
          aria-hidden
          className={classNames('shrink-0 text-[#6E6A82] transition-transform', expanded && 'rotate-180')}
        />
      </button>
      {!expanded && !contact.isSettled ? (
        <div className="hidden px-3 pb-2.5 pl-[58px] max-sm:block" aria-hidden>
          <ProgressBar value={repaidShare} max={100} size="sm" tone="primary" />
        </div>
      ) : null}

      {expanded ? (
        <div className="space-y-4 border-t border-[#E6E3F2] px-[22px] pb-[22px] pt-4 max-sm:px-4 max-sm:pb-4">
          {contact.note ? (
            <p className="break-words text-[13px] text-[#6E6A82]">{contact.note}</p>
          ) : null}
          <div className="max-w-[320px]">
            <ProgressBar value={repaidShare} max={100} size="md" tone="primary" />
            <p className="mt-1 text-xs text-[#6E6A82]">
              Visszakapva {Math.round(repaidShare)}% · {contact.entries.length} tétel
            </p>
          </div>
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => onAddEntry('lent')}>
                <Plus size={12} />
                Kiadtam
              </Button>
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => onAddEntry('repaid')}>
                Visszakaptam
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" className="min-h-11 min-w-11" aria-label="Szerkesztés" onClick={onEditContact}>
                <Pencil size={14} />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" className="min-h-11 min-w-11" aria-label="Törlés" onClick={onDeleteContact}>
                <Trash2 size={14} />
              </Button>
            </div>
          ) : null}
          <dl className="grid grid-cols-3 gap-3 max-sm:gap-2">
            {(
              [
                ['Összesen kiadva', contact.totalLent],
                ['Visszakapva', contact.totalRepaid],
                ['Hátralék', contact.outstanding],
              ] as const
            ).map(([label, amount]) => (
              <div key={label} className="rounded-[10px] bg-[#EFEDFD] px-3.5 py-3 max-sm:rounded-none max-sm:bg-transparent max-sm:p-0">
                <dt className="text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">{label}</dt>
                <dd className="mt-0.5 text-[17px] font-extrabold tabular-nums text-[#211D33] max-sm:text-sm">
                  {receivablesCalculations.formatMoney(amount, 'HUF')}
                </dd>
              </div>
            ))}
          </dl>

          {entries.length === 0 ? (
            <p className="text-sm text-[#6E6A82]">Még nincs tétel — add hozzá, mennyit adtál vagy kaptál vissza.</p>
          ) : (
            <ul className="divide-y divide-[#E6E3F2]">
              {entries.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <IconPod
                    icon={entry.entryType === 'lent' ? ArrowUpRight : ArrowDownLeft}
                    tone={ENTRY_TONES[entry.entryType]}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[#211D33]">
                      {RECEIVABLE_ENTRY_TYPE_LABELS[entry.entryType]}
                      {entry.note ? <span className="font-normal text-[#6E6A82]"> · {entry.note}</span> : null}
                    </span>
                    <span className="block text-xs text-[#6E6A82]">
                      <span className="whitespace-nowrap tabular-nums">{formatDate(entry.entryDate)}</span> · {RECEIVABLE_SOURCE_LABELS[entry.source]}
                    </span>
                  </span>
                  <span className="max-sm:hidden">
                    <StatusPill status={entry.entryType === 'lent' ? 'warning' : 'success'}>
                      {entry.entryType === 'lent' ? 'Kiadva' : 'Visszakapva'}
                    </StatusPill>
                  </span>
                  <span
                    className={classNames(
                      'shrink-0 whitespace-nowrap font-extrabold tabular-nums',
                      entry.entryType === 'lent' ? 'text-[#211D33]' : 'text-[#177A4C]',
                    )}
                  >
                    {entry.entryType === 'lent' ? '−' : '+'}
                    {receivablesCalculations.formatMoney(entry.amount, entry.currency)}
                  </span>
                  {canEdit ? (
                    <span className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Tétel szerkesztése" onClick={() => onEditEntry(entry)}>
                        <Pencil size={12} />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Tétel törlése" onClick={() => onDeleteEntry(entry)}>
                        <Trash2 size={12} />
                      </Button>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </article>
  );
}
