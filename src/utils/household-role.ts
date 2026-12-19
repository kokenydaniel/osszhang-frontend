import type { HouseholdUserRole, UserProfile } from '@/types';
import { HOUSEHOLD_ROLE_META } from '@/config/household-roles';

export type HouseholdRole = HouseholdUserRole;

export function normalizeHouseholdRole(role: string | undefined | null): HouseholdRole | string | undefined {
  if (!role) return undefined;
  if (role === 'viewer') return 'reader';
  if (role === 'member') return 'editor';
  if (role === 'owner') return 'admin';
  return role;
}

/** Hungarian display label for a household role (admin = Tulajdonos). */
export function householdRoleLabel(role: string | undefined | null): string {
  const normalized = normalizeHouseholdRole(role);
  if (
    normalized === 'admin' ||
    normalized === 'editor' ||
    normalized === 'reader' ||
    normalized === 'partial'
  ) {
    return HOUSEHOLD_ROLE_META[normalized].label;
  }
  return 'Tag';
}

export function isHouseholdReader(user: UserProfile | null | undefined): boolean {
  const role = normalizeHouseholdRole(user?.role);
  return role === 'reader';
}

/** Partial participant: only utilities (rezsi) and their own share. */
export function isPartialHouseholdUser(user: UserProfile | null | undefined): boolean {
  return normalizeHouseholdRole(user?.role) === 'partial';
}

export function canEditHousehold(user: UserProfile | null | undefined): boolean {
  if (!user) return false;
  const role = normalizeHouseholdRole(user.role);
  return role === 'admin' || role === 'editor';
}

export function isHouseholdAdmin(user: UserProfile | null | undefined): boolean {
  return user?.role === 'admin';
}

/** Where a partial participant lands after login / invitation accept. */
export const PARTIAL_HOME_PATH = '/rezsi-es-kozmuvek?view=bills';

/**
 * Routes a partial participant may open: utilities plus their own profile
 * settings (name, e-mail, password) and help. Everything else redirects
 * to the utilities page.
 */
const PARTIAL_ALLOWED_PREFIXES = ['/rezsi-es-kozmuvek', '/utilities', '/settings', '/help'] as const;

export function isPathAllowedForPartial(pathname: string): boolean {
  return PARTIAL_ALLOWED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Landing path right after a successful login / register / invite accept. */
export function postLoginPath(user: UserProfile | null | undefined): string {
  return isPartialHouseholdUser(user) ? PARTIAL_HOME_PATH : '/';
}
