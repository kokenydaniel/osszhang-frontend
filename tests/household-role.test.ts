import { describe, expect, it } from 'vitest';
import type { UserProfile } from '@/types';
import {
  canEditHousehold,
  householdRoleLabel,
  isPartialHouseholdUser,
  isPathAllowedForPartial,
  postLoginPath,
} from '@/utils/household-role';
import { canAccessModule } from '@/helpers/module-access';
import { canAccessModuleByTier } from '@/helpers/check-access';
import { isAppLockExemptPath } from '@/helpers/app-lock';

function userWithRole(role: UserProfile['role'], permissions: string[] = []): UserProfile {
  return {
    id: 1,
    first_name: 'Anna',
    last_name: 'Kovács',
    username: 'anna',
    email: 'anna@pelda.hu',
    role,
    permissions,
    household: {
      id: 1,
      name: 'Kovács család',
      invite_code: 'teszt',
      budget_enabled: true,
      utilities_enabled: true,
      meters_enabled: true,
      savings_enabled: true,
    },
  };
}

describe('household role labels', () => {
  it('labels every role in plain Hungarian, including partial', () => {
    expect(householdRoleLabel('admin')).toBe('Tulajdonos');
    expect(householdRoleLabel('editor')).toBe('Szerkesztő');
    expect(householdRoleLabel('reader')).toBe('Csak néző');
    expect(householdRoleLabel('partial')).toBe('Részleges résztvevő');
    expect(householdRoleLabel('viewer')).toBe('Csak néző');
    expect(householdRoleLabel(undefined)).toBe('Tag');
  });

  it('only owner and editor can edit; reader and partial cannot', () => {
    expect(canEditHousehold(userWithRole('admin'))).toBe(true);
    expect(canEditHousehold(userWithRole('editor'))).toBe(true);
    expect(canEditHousehold(userWithRole('reader'))).toBe(false);
    expect(canEditHousehold(userWithRole('partial'))).toBe(false);
    expect(canEditHousehold(null)).toBe(false);
  });
});

describe('partial participant guard', () => {
  const partial = userWithRole('partial', ['utilities', 'budget', 'savings']);

  it('is recognised as partial and lands on utilities after login', () => {
    expect(isPartialHouseholdUser(partial)).toBe(true);
    expect(isPartialHouseholdUser(userWithRole('editor'))).toBe(false);
    expect(postLoginPath(partial)).toBe('/rezsi-es-kozmuvek?view=bills');
    expect(postLoginPath(userWithRole('admin'))).toBe('/');
    expect(postLoginPath(null)).toBe('/');
  });

  it('may only open utilities, own settings and help', () => {
    expect(isPathAllowedForPartial('/rezsi-es-kozmuvek')).toBe(true);
    expect(isPathAllowedForPartial('/utilities')).toBe(true);
    expect(isPathAllowedForPartial('/settings')).toBe(true);
    expect(isPathAllowedForPartial('/help')).toBe(true);
    expect(isPathAllowedForPartial('/')).toBe(false);
    expect(isPathAllowedForPartial('/budget')).toBe(false);
    expect(isPathAllowedForPartial('/savings')).toBe(false);
    expect(isPathAllowedForPartial('/meters')).toBe(false);
    expect(isPathAllowedForPartial('/utilities-old')).toBe(false);
  });

  it('can access only the utilities module, whatever permissions say', () => {
    expect(canAccessModule(partial, 'utilities')).toBe(true);
    expect(canAccessModule(partial, 'budget')).toBe(false);
    expect(canAccessModule(partial, 'savings')).toBe(false);
    expect(canAccessModule(partial, 'meters')).toBe(false);
  });

  it('is never tier-locked out of utilities, and only utilities', () => {
    expect(canAccessModuleByTier(partial, 'utilities')).toBe(true);
    expect(canAccessModuleByTier(partial, 'budget')).toBe(false);
    expect(canAccessModuleByTier(partial, 'savings')).toBe(false);
  });
});

describe('public auth routes and the app lock', () => {
  it('forgot/reset password and invitation pages are lock-exempt', () => {
    expect(isAppLockExemptPath('/forgot-password')).toBe(true);
    expect(isAppLockExemptPath('/reset-password')).toBe(true);
    expect(isAppLockExemptPath('/invite/abc123')).toBe(true);
    expect(isAppLockExemptPath('/invites')).toBe(false);
  });
});
