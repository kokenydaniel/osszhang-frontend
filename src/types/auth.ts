import type { RawApiHousehold } from './household';
import type { RawApiWallet, SubscriptionTier } from './wallet';
import type { SystemAnnouncement, ProductUpdate } from './admin';

export type PlatformFeatureFlagKey = string;
export type PlatformFeatureFlags = Partial<Record<PlatformFeatureFlagKey, boolean>>;

/**
 * Household role of a user:
 * - admin: household owner, sees and edits everything, invites members
 * - editor: sees and edits the shared household data
 * - reader: sees everything, edits nothing
 * - partial: partial participant, only utilities (rezsi) and their own share
 */
export type HouseholdUserRole = 'admin' | 'editor' | 'reader' | 'partial';

/** Roles an invitation can grant (the owner role is never invited). */
export type InviteRole = 'editor' | 'reader' | 'partial';

export interface UserProfile {
  id: number;
  first_name: string;
  last_name: string;
  username: string;
  email?: string | null;
  must_change_password?: boolean;
  role: HouseholdUserRole;
  permissions?: string[];
  lifetime_admin?: boolean;
  beta_mode?: boolean;
  effective_tier?: SubscriptionTier;
  billing_tier?: SubscriptionTier;
  platform_feature_flags?: PlatformFeatureFlags;
  system_announcement?: SystemAnnouncement | null;
  pending_product_update?: ProductUpdate | null;
  wallets?: RawApiWallet[];
  household?: RawApiHousehold;
}

export type RawApiUser = UserProfile;

/** Auth payload returned by login / register / invitation accept. */
export interface AuthPayload {
  access_token: string;
  token: string;
  user: RawApiUser;
}

export interface ForgotPasswordResult {
  message: string;
  mail_configured: boolean;
}

/** Public preview of an invitation, shown before accepting it. */
export interface InvitationPreview {
  household_name: string;
  inviter_name: string;
  email: string | null;
  role: InviteRole;
  permissions: string[];
  expires_at: string | null;
}

/** A pending invitation as listed for the household admin. */
export interface HouseholdInvitation {
  id: number;
  email: string | null;
  role: InviteRole;
  permissions: string[];
  expires_at: string | null;
  created_at: string | null;
}

export interface CreateInvitationResult {
  invitation: HouseholdInvitation;
  invite_url: string;
  token: string;
  mail_configured: boolean;
}
