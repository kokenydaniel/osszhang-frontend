'use client';

import React, { useState } from 'react';
import classNames from 'classnames';
import { Check, Lock, LockOpen, Scale, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { formatHUF } from '@/utils';
import {
  addParticipant,
  equalizePercents,
  redistributePercents,
  removeParticipant,
  type SplitParticipant,
} from '@/calculations/utility-split';

export interface SplitEditorMember {
  id: number;
  name: string;
  role?: string;
}

interface SplitParticipantsEditorProps {
  participants: SplitParticipant[];
  /** Household members the participants are picked from. */
  members: SplitEditorMember[];
  onChange: (next: SplitParticipant[]) => void;
  /** When given, each row also shows that participant's Ft share. */
  totalAmount?: number;
  /** Fewest participants allowed (removing stops there). */
  minParticipants?: number;
  disabled?: boolean;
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
 * Participant rows with a percent slider each. Moving one slider
 * redistributes the difference over the other unlocked participants
 * proportionally, so the total is always exactly 100% and saving is
 * never blocked by the sum. The lock pins a participant's percent;
 * when everyone else is locked, the slider simply cannot move past
 * the remaining percent.
 */
export function SplitParticipantsEditor({
  participants,
  members,
  onChange,
  totalAmount,
  minParticipants = 1,
  disabled = false,
}: SplitParticipantsEditorProps) {
  const [lockedIds, setLockedIds] = useState<ReadonlySet<number>>(new Set());
  const nameOf = (userId: number) =>
    members.find((m) => Number(m.id) === userId)?.name || 'Családtag';
  const available = members.filter(
    (m) => !participants.some((p) => p.userId === Number(m.id)),
  );
  const total = participants.reduce((s, p) => s + p.percent, 0);

  const toggleLock = (userId: number) => {
    setLockedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ul className="flex min-w-0 flex-col divide-y divide-[#D9E2EF] rounded-[10px] border border-[#D9E2EF] bg-white">
        {participants.map((participant) => {
          const name = nameOf(participant.userId);
          const locked = lockedIds.has(participant.userId);
          const shareAmount =
            totalAmount != null ? (totalAmount * participant.percent) / 100 : null;
          return (
            <li key={participant.userId} className="min-w-0 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E3EEF9] text-xs font-bold text-[#125E9F]"
                >
                  {initials(name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold leading-tight text-[#13233B]">
                    {name}
                  </span>
                  {shareAmount != null ? (
                    <span className="block text-xs tabular-nums text-[#5A6B84]">
                      {formatHUF(shareAmount)}
                    </span>
                  ) : null}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    step={1}
                    value={participant.percent}
                    disabled={disabled || locked}
                    aria-label={`${name} része százalékban`}
                    className="h-10 w-16 rounded-[8px] border border-[#D9E2EF] bg-white px-2 text-right text-sm font-bold tabular-nums text-[#13233B] outline-none focus-visible:border-[#1673C4] focus-visible:ring-2 focus-visible:ring-[#1673C4]/30 disabled:opacity-50"
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      if (!Number.isFinite(value)) return;
                      onChange(
                        redistributePercents(participants, participant.userId, value, lockedIds),
                      );
                    }}
                  />
                  <span aria-hidden className="text-sm font-bold text-[#5A6B84]">
                    %
                  </span>
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-pressed={locked}
                  aria-label={
                    locked
                      ? `${name} arányának feloldása`
                      : `${name} arányának rögzítése`
                  }
                  title={
                    locked
                      ? 'Rögzítve: a többiek csúszkája nem mozdítja. Koppints a feloldáshoz.'
                      : 'Arány rögzítése: a többiek csúszkája nem mozdítja.'
                  }
                  onClick={() => toggleLock(participant.userId)}
                  className={classNames(
                    'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] transition-colors disabled:opacity-50',
                    locked
                      ? 'bg-[#1673C4] text-white'
                      : 'text-[#5A6B84] hover:bg-[#EEF4FB] hover:text-[#125E9F]',
                  )}
                >
                  {locked ? (
                    <Lock size={16} aria-hidden />
                  ) : (
                    <LockOpen size={16} aria-hidden />
                  )}
                </button>
                <button
                  type="button"
                  disabled={disabled || participants.length <= minParticipants}
                  aria-label={`${name} eltávolítása a megosztásból`}
                  title="Eltávolítás a megosztásból"
                  onClick={() => {
                    setLockedIds((prev) => {
                      const next = new Set(prev);
                      next.delete(participant.userId);
                      return next;
                    });
                    onChange(removeParticipant(participants, participant.userId));
                  }}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#B42318] transition-colors hover:bg-[#FDEBEC] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={participant.percent}
                disabled={disabled || locked}
                aria-label={`${name} része csúszkán, százalékban`}
                className="h-11 w-full min-w-0 cursor-pointer accent-[#1673C4] disabled:cursor-not-allowed disabled:opacity-50 sm:h-8"
                onChange={(e) =>
                  onChange(
                    redistributePercents(
                      participants,
                      participant.userId,
                      Number(e.target.value),
                      lockedIds,
                    ),
                  )
                }
              />
            </li>
          );
        })}
      </ul>

      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <p className="inline-flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#137A4C]">
          <Check size={15} aria-hidden className="shrink-0" />
          Összesen {total}%
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          disabled={disabled || participants.length < 2}
          onClick={() => onChange(equalizePercents(participants, lockedIds))}
        >
          <Scale size={14} aria-hidden /> Egyenlően elosztom
        </Button>
        {available.length > 0 ? (
          <NativeSelect
            value=""
            disabled={disabled}
            aria-label="Résztvevő hozzáadása"
            wrapperClassName="min-w-0 flex-1 basis-44"
            onChange={(e) => {
              if (e.target.value) onChange(addParticipant(participants, Number(e.target.value)));
            }}
          >
            <option value="">+ Résztvevő hozzáadása…</option>
            {available.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </NativeSelect>
        ) : null}
      </div>
      <p className="text-[13px] leading-relaxed text-[#5A6B84]">
        Egy csúszka mozgatásakor a többiek aránya magától igazodik, az összesen mindig 100%.
        A lakat rögzíti egy résztvevő arányát, azt a többiek csúszkája nem mozdítja el.
      </p>
    </div>
  );
}
