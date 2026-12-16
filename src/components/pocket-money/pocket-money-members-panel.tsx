'use client';

import { UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InsightPanel } from '@/components/design';
import type { PocketMoneyDisplayMember } from '@/types/pocket-money';
import { PocketMoneyMemberCard } from './pocket-money-member-card';

type PocketMoneyMembersPanelProps = {
  members: PocketMoneyDisplayMember[];
  selectedMemberKey: string | null;
  onSelectMember: (key: string | null) => void;
  canEdit?: boolean;
  onAddMember?: () => void;
  onEditMember?: (member: PocketMoneyDisplayMember) => void;
  onDeleteMember?: (member: PocketMoneyDisplayMember) => void;
};

export function PocketMoneyMembersPanel({
  members,
  selectedMemberKey,
  onSelectMember,
  canEdit,
  onAddMember,
  onEditMember,
  onDeleteMember,
}: PocketMoneyMembersPanelProps) {
  const hasMembers = members.length > 0;

  return (
    <InsightPanel
      title="Családtagok egyenlege"
      icon={Users}
     
      action={
        canEdit && onAddMember ? (
          <Button type="button" variant="outline" size="sm" onClick={onAddMember}>
            <UserPlus size={14} />
            Gyerek hozzáadása
          </Button>
        ) : undefined
      }
    >
      <div className="mb-4 flex gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <FilterChip active={selectedMemberKey === null} onClick={() => onSelectMember(null)}>
          Mindenki
        </FilterChip>
        {members.map((m) => (
          <FilterChip
            key={m.memberKey}
            active={selectedMemberKey === m.memberKey}
            onClick={() => onSelectMember(selectedMemberKey === m.memberKey ? null : m.memberKey)}
          >
            {m.memberLabel}
          </FilterChip>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-h-[8rem]">
        {hasMembers ? (
          members.map((m) => (
            <PocketMoneyMemberCard
              key={m.memberKey}
              member={m}
              active={selectedMemberKey === m.memberKey}
              canEdit={canEdit}
              onSelect={() => onSelectMember(selectedMemberKey === m.memberKey ? null : m.memberKey)}
              onEdit={onEditMember ? () => onEditMember(m) : undefined}
              onDelete={onDeleteMember ? () => onDeleteMember(m) : undefined}
            />
          ))
        ) : (
          <p className="text-sm text-[#5A6B84] col-span-full self-center px-1">
            {canEdit
              ? 'Add hozzá a gyereket, majd rögzítsd az első zsebpénz tételt.'
              : 'Még nincs gyerek vagy tétel ebben a hónapban.'}
          </p>
        )}
      </div>
    </InsightPanel>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-bold transition-colors ${
        active
          ? 'border-[#1673C4] bg-[#1673C4] text-white'
          : 'border-[#D9E2EF] bg-white text-[#5A6B84] hover:bg-[#E3EEF9]/60'
      }`}
    >
      {children}
    </button>
  );
}
