'use client';

import React, { useState } from 'react';
import classNames from 'classnames';
import { Check, Lock, LockOpen, Pencil, Plus, Scale, Trash2, Users, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { formatHUF } from '@/utils';
import {
  addParticipant,
  equalizePercents,
  isGroupParticipant,
  participantKey,
  participantMemberIds,
  participantName,
  redistributePercents,
  removeParticipant,
  splitGroupParticipant,
  upsertGroupParticipant,
  type ParticipantKey,
  type SplitGroupParticipant,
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

interface GroupDraft {
  /** Participant key being edited, or null for a new group. */
  editingKey: ParticipantKey | null;
  name: string;
  memberIds: number[];
}

/**
 * Participant rows with a percent slider each. A participant is one
 * person or a named group of members sharing one pot. Moving one
 * slider redistributes the difference over the other unlocked
 * participants proportionally, so the total is always exactly 100%
 * and saving is never blocked by the sum. The lock pins a
 * participant's percent. Groups can be created, renamed, re-membered
 * and split back into standalone persons; a member belongs to at
 * most one participant, and a partial-role member can only take
 * part standalone, never inside a group.
 */
export function SplitParticipantsEditor({
  participants,
  members,
  onChange,
  totalAmount,
  minParticipants = 1,
  disabled = false,
}: SplitParticipantsEditorProps) {
  const [lockedKeys, setLockedKeys] = useState<ReadonlySet<ParticipantKey>>(new Set());
  const [groupDraft, setGroupDraft] = useState<GroupDraft | null>(null);
  const [groupError, setGroupError] = useState<string | null>(null);

  const nameOf = (userId: number) =>
    members.find((m) => Number(m.id) === userId)?.name || 'Családtag';
  const claimedIds = new Set(participants.flatMap(participantMemberIds));
  const available = members.filter((m) => !claimedIds.has(Number(m.id)));
  const total = participants.reduce((s, p) => s + p.percent, 0);

  const toggleLock = (key: ParticipantKey) => {
    setLockedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openNewGroup = () => {
    setGroupError(null);
    setGroupDraft({ editingKey: null, name: '', memberIds: [] });
  };

  const openEditGroup = (group: SplitGroupParticipant) => {
    setGroupError(null);
    setGroupDraft({
      editingKey: participantKey(group),
      name: group.name,
      memberIds: [...group.memberUserIds],
    });
  };

  const saveGroupDraft = () => {
    if (!groupDraft) return;
    const name = groupDraft.name.trim();
    if (!name) {
      setGroupError('Adj nevet a csoportnak, például a közös kassza nevét.');
      return;
    }
    if (groupDraft.memberIds.length < 2) {
      setGroupError('Egy csoportba legalább két tag kell.');
      return;
    }
    const editingGroup = groupDraft.editingKey
      ? participants.find(
          (p): p is SplitGroupParticipant =>
            isGroupParticipant(p) && participantKey(p) === groupDraft.editingKey,
        )
      : null;
    onChange(
      upsertGroupParticipant(participants, {
        id: editingGroup?.id,
        name,
        memberUserIds: [...groupDraft.memberIds],
      }),
    );
    setGroupDraft(null);
    setGroupError(null);
  };

  const splitGroup = (group: SplitGroupParticipant) => {
    setGroupDraft(null);
    setGroupError(null);
    onChange(splitGroupParticipant(participants, group.id));
  };

  // Members selectable in the group draft: standalone person
  // participants can be absorbed into the group; members of another
  // group and partial-role members are listed but disabled.
  const draftMemberState = (member: SplitEditorMember) => {
    const memberId = Number(member.id);
    const editing = groupDraft?.editingKey
      ? participants.find((p) => participantKey(p) === groupDraft.editingKey)
      : null;
    const inEditingGroup = editing
      ? participantMemberIds(editing).includes(memberId)
      : false;
    const inOtherGroup = participants.some(
      (p) =>
        isGroupParticipant(p) &&
        participantKey(p) !== groupDraft?.editingKey &&
        p.memberUserIds.includes(memberId),
    );
    const standalone = participants.some(
      (p) => !isGroupParticipant(p) && p.userId === memberId,
    );
    return {
      claimedElsewhere: inOtherGroup,
      standalone: standalone && !inEditingGroup,
      isPartial: member.role === 'partial',
    };
  };

  const groupDraftPanel = groupDraft ? (
    <div className="flex min-w-0 flex-col gap-2 rounded-[10px] border border-[#9FC4E5] bg-[#F4F9FE] p-3">
      <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#0B3D6E]">
        <Users size={15} aria-hidden className="shrink-0 text-[#1673C4]" />
        {groupDraft.editingKey ? 'Csoport szerkesztése' : 'Új csoport'}
      </p>
      <label className="flex min-w-0 flex-col gap-1 text-[13px] font-semibold text-[#13233B]">
        Csoport neve
        <input
          type="text"
          value={groupDraft.name}
          disabled={disabled}
          placeholder="Pl. Közös kassza"
          aria-label="Csoport neve"
          className="min-h-11 min-w-0 rounded-[8px] border border-[#D9E2EF] bg-white px-2.5 text-sm font-medium text-[#13233B] outline-none focus-visible:border-[#1673C4] focus-visible:ring-2 focus-visible:ring-[#1673C4]/30 disabled:opacity-50"
          onChange={(e) => setGroupDraft({ ...groupDraft, name: e.target.value })}
        />
      </label>
      <fieldset className="min-w-0">
        <legend className="mb-1 text-[13px] font-semibold text-[#13233B]">
          Tagok a csoportban
        </legend>
        <ul className="flex min-w-0 flex-col divide-y divide-[#D9E2EF] rounded-[8px] border border-[#D9E2EF] bg-white">
          {members.map((member) => {
            const memberId = Number(member.id);
            const { claimedElsewhere, standalone, isPartial } = draftMemberState(member);
            const checked = groupDraft.memberIds.includes(memberId);
            const rowDisabled = disabled || claimedElsewhere || isPartial;
            return (
              <li key={memberId}>
                <label
                  className={classNames(
                    'flex min-h-11 min-w-0 items-center gap-2.5 px-3 py-2 text-sm',
                    rowDisabled ? 'text-[#8A9BB3]' : 'text-[#13233B]',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={rowDisabled}
                    aria-label={`${member.name} a csoport tagja`}
                    className="h-5 w-5 shrink-0 accent-[#1673C4]"
                    onChange={(e) =>
                      setGroupDraft({
                        ...groupDraft,
                        memberIds: e.target.checked
                          ? [...groupDraft.memberIds, memberId]
                          : groupDraft.memberIds.filter((id) => id !== memberId),
                      })
                    }
                  />
                  <span className="min-w-0 flex-1 truncate font-semibold">{member.name}</span>
                  <span className="shrink-0 text-xs text-[#5A6B84]">
                    {isPartial
                      ? 'részleges: csak önállóan'
                      : claimedElsewhere
                        ? 'másik csoportban van'
                        : checked
                          ? standalone
                            ? 'beolvad a csoportba'
                            : 'ebben a csoportban'
                          : standalone
                            ? 'saját résztvevő'
                            : ''}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <p className="text-[13px] leading-relaxed text-[#40596F]">
        Egy ember egyszerre csak egy résztvevőhöz tartozhat: vagy egy csoport tagja, vagy
        saját résztvevő. Aki most saját résztvevő és bejelölöd, beolvad a csoportba, a
        százaléka a csoportéhoz adódik. A csoport tagjai között nincs külön elszámolás,
        együtt viselik a csoport részét. Részleges résztvevő nem lehet csoport tagja.
      </p>
      {groupError ? (
        <p role="alert" className="text-[13px] font-semibold text-[#B42318]">
          {groupError}
        </p>
      ) : null}
      <div className="flex min-w-0 flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className="min-h-11"
          disabled={disabled}
          onClick={saveGroupDraft}
        >
          <Check size={14} aria-hidden />
          {groupDraft.editingKey ? 'Csoport mentése' : 'Csoport létrehozása'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          disabled={disabled}
          onClick={() => {
            setGroupDraft(null);
            setGroupError(null);
          }}
        >
          <X size={14} aria-hidden /> Mégse
        </Button>
        {groupDraft.editingKey
          ? (() => {
              const group = participants.find(
                (p): p is SplitGroupParticipant =>
                  isGroupParticipant(p) && participantKey(p) === groupDraft.editingKey,
              );
              return group ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  disabled={disabled}
                  onClick={() => splitGroup(group)}
                >
                  Csoport szétbontása személyekre
                </Button>
              ) : null;
            })()
          : null}
      </div>
      {groupDraft.editingKey ? (
        <p className="text-[13px] leading-relaxed text-[#5A6B84]">
          Szétbontás után a tagok külön résztvevők lesznek, saját százalékkal (a csoport
          százaléka egyenlően oszlik szét közöttük, csúszkával módosítható). A korábbi
          hónapok elszámolása változatlan marad.
        </p>
      ) : null}
    </div>
  ) : null;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ul className="flex min-w-0 flex-col divide-y divide-[#D9E2EF] rounded-[10px] border border-[#D9E2EF] bg-white">
        {participants.map((participant) => {
          const key = participantKey(participant);
          const name = participantName(participant, members);
          const group = isGroupParticipant(participant) ? participant : null;
          const locked = lockedKeys.has(key);
          const shareAmount =
            totalAmount != null ? (totalAmount * participant.percent) / 100 : null;
          return (
            <li
              key={key}
              className={classNames(
                'min-w-0 px-3 py-2',
                group && 'bg-[#F4F9FE]',
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden
                  className={classNames(
                    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                    group ? 'bg-[#1673C4] text-white' : 'bg-[#E3EEF9] text-[#125E9F]',
                  )}
                >
                  {group ? <Users size={15} aria-hidden /> : initials(name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold leading-tight text-[#13233B]">
                    {name}
                  </span>
                  <span className="block truncate text-xs leading-tight text-[#5A6B84]">
                    {group
                      ? `csoport · ${group.memberUserIds.map(nameOf).join(' + ')}`
                      : 'személy'}
                    {shareAmount != null ? (
                      <span className="tabular-nums"> · {formatHUF(shareAmount)}</span>
                    ) : null}
                  </span>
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
                      onChange(redistributePercents(participants, key, value, lockedKeys));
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
                  onClick={() => toggleLock(key)}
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
                {group ? (
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`${name} csoport szerkesztése`}
                    title="Csoport szerkesztése: név és tagok"
                    onClick={() => openEditGroup(group)}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#125E9F] transition-colors hover:bg-[#EEF4FB] disabled:opacity-50"
                  >
                    <Pencil size={16} aria-hidden />
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={disabled || participants.length <= minParticipants}
                  aria-label={`${name} eltávolítása a megosztásból`}
                  title="Eltávolítás a megosztásból"
                  onClick={() => {
                    setLockedKeys((prev) => {
                      const next = new Set(prev);
                      next.delete(key);
                      return next;
                    });
                    if (groupDraft?.editingKey === key) setGroupDraft(null);
                    onChange(removeParticipant(participants, key));
                  }}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#B42318] transition-colors hover:bg-[#FDEBEC] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
              {group ? (
                <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5" aria-label={`${name} tagjai`}>
                  {group.memberUserIds.map((memberId) => (
                    <li
                      key={memberId}
                      className="inline-flex min-w-0 items-center rounded-full border border-[#C9DCEE] bg-white px-2.5 py-1 text-xs font-semibold text-[#40596F]"
                    >
                      <span className="min-w-0 truncate">{nameOf(memberId)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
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
                    redistributePercents(participants, key, Number(e.target.value), lockedKeys),
                  )
                }
              />
            </li>
          );
        })}
      </ul>

      {groupDraftPanel}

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
          onClick={() => onChange(equalizePercents(participants, lockedKeys))}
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
        {!groupDraft ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={disabled}
            onClick={openNewGroup}
          >
            <Plus size={14} aria-hidden /> Csoport
          </Button>
        ) : null}
      </div>
      <p className="text-[13px] leading-relaxed text-[#5A6B84]">
        Egy csúszka mozgatásakor a többiek aránya magától igazodik, az összesen mindig 100%.
        A lakat rögzíti egy résztvevő arányát, azt a többiek csúszkája nem mozdítja el.
        Résztvevő lehet egy személy, vagy egy csoport is: a csoport tagjai együtt, egy
        résztvevőként szerepelnek, egymás között nem számolnak el.
      </p>
    </div>
  );
}
