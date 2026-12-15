/**
 * Registration waitlist (option C) and household audit log shapes.
 * Field names follow the backend contract (camelCase); the normalizers in
 * `@/utils/security` also accept snake_case variants so a backend that
 * serializes differently does not break the panels.
 */

export type WaitlistStatus = 'pending' | 'approved' | 'rejected' | (string & {});

export interface WaitlistEntry {
  id: number;
  name: string;
  email: string;
  householdName: string;
  status: WaitlistStatus;
  createdAt: string | null;
}

export interface AuditLogEntry {
  id: number;
  actorName: string;
  action: string;
  subjectType: string | null;
  subjectId: number | string | null;
  summary: string;
  createdAt: string | null;
}

/** Result of POST /register once the waitlist is live (HTTP 202). */
export interface RegisterWaitlistedResult {
  status: 'waitlisted';
  message: string;
}
