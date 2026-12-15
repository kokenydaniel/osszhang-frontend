import config, { type ModuleId } from '@/config/config';
import { isPlatformModuleReleased } from '@/config/platform-modules';
import type { UserProfile } from '@/types';
import { isPartialHouseholdUser } from '@/utils/household-role';
import { canAccessModuleByTier } from '@/helpers/check-access';

export type { ModuleId };

export const moduleIds = config.modules.ids;

export function isHouseholdModuleId(id: string): id is ModuleId {
  return (config.modules.ids as readonly string[]).includes(id);
}

export const MODULE_IDS = config.modules.ids;

export const MODULE_LABELS = config.modules.labels;

type HouseholdLike = NonNullable<UserProfile['household']>;

function readFlag(household: HouseholdLike | undefined, snake: string, camel: string): boolean {
  if (!household) return false;
  const record = household as unknown as Record<string, unknown>;
  if (record[snake] !== undefined) return Boolean(record[snake]);
  if (record[camel] !== undefined) return Boolean(record[camel]);
  return false;
}

export function isModuleEnabled(household: HouseholdLike | undefined, moduleId: ModuleId): boolean {
  const flags = config.modules.householdFlags[moduleId];
  if (!flags) return false;
  const [snake, camel] = flags;
  return readFlag(household, snake, camel);
}

export function canAccessModule(
  user: UserProfile | null | undefined,
  moduleId: ModuleId | string,
): boolean {
  if (!user || !isHouseholdModuleId(moduleId)) return false;
  if (!user.lifetime_admin && !isPlatformModuleReleased(user, moduleId)) {
    return false;
  }
  if (!isModuleEnabled(user.household, moduleId)) return false;
  // Partial participant (e.g. only shares the utilities): never any other
  // module, whatever stale permissions the account may carry.
  if (isPartialHouseholdUser(user)) return moduleId === 'utilities';
  if (user.role === 'admin') return true;
  return user.permissions?.includes(moduleId) ?? false;
}

export function canUseModuleWithTier(
  user: UserProfile | null | undefined,
  moduleId: ModuleId | string,
): boolean {
  if (!isHouseholdModuleId(moduleId)) return false;
  return canAccessModule(user, moduleId) && canAccessModuleByTier(user, moduleId);
}

export function enabledModuleIds(household: HouseholdLike | undefined): ModuleId[] {
  return config.modules.ids.filter((id) => isModuleEnabled(household, id));
}
