import type { HouseholdUserRole, InviteRole } from '@/types/auth';

/**
 * Plain-language household role explanations.
 *
 * Examples deliberately use generic family roles (Apa / Anya / Nagypapa /
 * Nagymama) instead of real family members' names: this repository is
 * public, so no household member's name may be hardcoded in the UI.
 */
export interface HouseholdRoleMeta {
  role: HouseholdUserRole;
  label: string;
  summary: string;
  example: string;
}

export const HOUSEHOLD_ROLE_META: Record<HouseholdUserRole, HouseholdRoleMeta> = {
  admin: {
    role: 'admin',
    label: 'Tulajdonos',
    summary: 'Mindent lát és szerkeszt, és ő hívhat meg új tagokat.',
    example: 'Apa hozza létre a háztartást, ezért ő a tulajdonos.',
  },
  editor: {
    role: 'editor',
    label: 'Szerkesztő',
    summary: 'Látja és szerkeszti a közös pénzügyeket, mint a tulajdonos.',
    example: 'Anya szerkesztőként rögzíti a bevásárlást és a számlákat.',
  },
  reader: {
    role: 'reader',
    label: 'Csak néző',
    summary: 'Mindent lát, de semmit nem tud módosítani.',
    example: 'Nagypapa csak nézőként követi, hogyan áll a család pénze.',
  },
  partial: {
    role: 'partial',
    label: 'Részleges résztvevő',
    summary: 'Csak a rezsit és a saját részét látja, mást nem.',
    example: 'Nagymama csak a rezsiben osztozik, ezért csak azt látja.',
  },
};

/** Roles offered on the invitation form, in display order. */
export const INVITE_ROLE_META: HouseholdRoleMeta[] = [
  HOUSEHOLD_ROLE_META.editor,
  HOUSEHOLD_ROLE_META.reader,
  HOUSEHOLD_ROLE_META.partial,
];

export function inviteRoleMeta(role: InviteRole): HouseholdRoleMeta {
  return HOUSEHOLD_ROLE_META[role];
}
