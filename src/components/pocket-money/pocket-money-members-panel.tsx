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
      <div className="flex flex-wrap gap-2 mb-4">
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
          <p className="text-sm text-[#6E6A82] col-span-full self-center px-1">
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
      className={`rounded-full border px-[9px] py-[2px] text-xs font-bold min-h-8 whitespace-nowrap shrink-0 transition-colors ${
        active
          ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
          : 'border-[#E6E3F2] bg-white text-[#6E6A82] hover:bg-[#EFEDFD]/60'
      }`}
    >
      {children}
    </button>
  );
}
