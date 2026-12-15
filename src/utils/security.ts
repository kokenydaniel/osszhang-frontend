import type { AttachmentScanStatus } from '@/types/attachments';
import type { AuditLogEntry, WaitlistEntry } from '@/types/security';

/**
 * Pure normalization + labeling for the security step (waitlist, audit log,
 * attachment scan status). Kept free of React and HTTP so it is unit-testable
 * and so every surface shows the exact same Hungarian wording.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickString(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim() !== '') return value;
    if (typeof value === 'number') return String(value);
  }
  return '';
}

function pickId(record: Record<string, unknown>): number | null {
  const value = record.id;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

/** Accepts a bare array, `{ data: [...] }` or `{ items: [...] }`. */
export function unwrapList(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  if (isRecord(body)) {
    if (Array.isArray(body.data)) return body.data;
    if (Array.isArray(body.items)) return body.items;
    if (isRecord(body.data)) return unwrapList(body.data);
  }
  return [];
}

export function normalizeWaitlist(body: unknown): WaitlistEntry[] {
  const entries: WaitlistEntry[] = [];
  for (const item of unwrapList(body)) {
    if (!isRecord(item)) continue;
    const id = pickId(item);
    if (id === null) continue;
    const first = pickString(item, ['firstName', 'first_name']);
    const last = pickString(item, ['lastName', 'last_name']);
    entries.push({
      id,
      name:
        pickString(item, ['name', 'fullName', 'full_name']) ||
        [last, first].filter(Boolean).join(' ') ||
        '—',
      email: pickString(item, ['email']) || '—',
      householdName:
        pickString(item, ['householdName', 'household_name']) || '—',
      status: pickString(item, ['status']) || 'pending',
      createdAt: pickString(item, ['createdAt', 'created_at']) || null,
    });
  }
  return entries;
}

export function isWaitlistPending(entry: Pick<WaitlistEntry, 'status'>): boolean {
  return entry.status === 'pending' || entry.status === 'waitlisted' || entry.status === '';
}

export function waitlistStatusMeta(status: string): {
  label: string;
  tone: 'warning' | 'success' | 'danger' | 'neutral';
} {
  if (status === 'approved') return { label: 'Jóváhagyva', tone: 'success' };
  if (status === 'rejected') return { label: 'Elutasítva', tone: 'danger' };
  if (status === 'pending' || status === 'waitlisted' || status === '') {
    return { label: 'Jóváhagyásra vár', tone: 'warning' };
  }
  return { label: status, tone: 'neutral' };
}

export function normalizeAuditLogs(body: unknown): AuditLogEntry[] {
  const entries: AuditLogEntry[] = [];
  for (const item of unwrapList(body)) {
    if (!isRecord(item)) continue;
    const id = pickId(item);
    if (id === null) continue;
    const actor = isRecord(item.actor) ? item.actor : null;
    const user = isRecord(item.user) ? item.user : null;
    const subjectId = item.subjectId ?? item.subject_id ?? null;
    entries.push({
      id,
      actorName:
        pickString(item, ['actorName', 'actor_name']) ||
        (actor ? pickString(actor, ['name']) : '') ||
        (user ? pickString(user, ['name']) : '') ||
        'Ismeretlen',
      action: pickString(item, ['action']),
      subjectType: pickString(item, ['subjectType', 'subject_type']) || null,
      subjectId:
        typeof subjectId === 'number' || typeof subjectId === 'string' ? subjectId : null,
      summary: pickString(item, ['summary', 'description', 'message']),
      createdAt: pickString(item, ['createdAt', 'created_at']) || null,
    });
  }
  // Newest first, whatever order the backend sent.
  return entries.sort((a, b) => {
    const at = a.createdAt ? Date.parse(a.createdAt) : Number.NaN;
    const bt = b.createdAt ? Date.parse(b.createdAt) : Number.NaN;
    if (!Number.isNaN(at) && !Number.isNaN(bt) && at !== bt) return bt - at;
    return b.id - a.id;
  });
}

export type AuditCategory = 'all' | 'budget' | 'utilities' | 'members' | 'login' | 'other';

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  all: 'Minden',
  budget: 'Költségvetés',
  utilities: 'Rezsi',
  members: 'Tagok',
  login: 'Belépések',
  other: 'Egyéb',
};

export function auditCategory(entry: Pick<AuditLogEntry, 'action' | 'subjectType' | 'summary'>): Exclude<AuditCategory, 'all'> {
  const haystack = `${entry.action} ${entry.subjectType ?? ''} ${entry.summary}`.toLowerCase();
  if (/login|logout|auth|belép|kijelentkez|passkey|jelszó/.test(haystack)) return 'login';
  if (/invit|member|household|tag|meghív|szerep|role/.test(haystack)) return 'members';
  if (/utilit|rezsi|bill|meter|közmű|számla/.test(haystack)) return 'utilities';
  if (/budget|költség|ledger|transaction|wallet|kassza|savings|megtakar/.test(haystack)) {
    return 'budget';
  }
  return 'other';
}

export function filterAuditLogs(entries: AuditLogEntry[], category: AuditCategory): AuditLogEntry[] {
  if (category === 'all') return entries;
  return entries.filter((entry) => auditCategory(entry) === category);
}

/** Human fallback when the backend sent no summary, only an action key. */
export function auditWhatLabel(entry: Pick<AuditLogEntry, 'action' | 'summary'>): string {
  if (entry.summary.trim() !== '') return entry.summary;
  const known: Record<string, string> = {
    login: 'belépett',
    logout: 'kijelentkezett',
    'invitation.created': 'meghívót küldött',
    'invitation.accepted': 'elfogadta a meghívót',
    'waitlist.approved': 'jóváhagyott egy jelentkezést',
    'waitlist.rejected': 'elutasított egy jelentkezést',
  };
  if (known[entry.action]) return known[entry.action];
  const pretty = entry.action.replace(/[._-]+/g, ' ').trim();
  return pretty !== '' ? pretty : 'módosított valamit';
}

export type AttachmentScanMeta = {
  label: string;
  tone: 'warning' | 'success' | 'danger' | 'neutral';
  downloadable: boolean;
};

/**
 * Honest scan labels. `undefined` (older backend that does not send the
 * field yet) returns null: the UI must not claim a file was checked, nor
 * that it is a legacy file, when it simply does not know.
 */
export function attachmentScanMeta(
  scanStatus: AttachmentScanStatus | string | null | undefined,
): AttachmentScanMeta | null {
  switch (scanStatus) {
    case 'pending_scan':
      return { label: 'Ellenőrzésre vár', tone: 'warning', downloadable: false };
    case 'scanned':
      return { label: 'Ellenőrizve', tone: 'success', downloadable: true };
    case 'rejected':
      return { label: 'Elutasítva', tone: 'danger', downloadable: false };
    case 'legacy_unscanned':
      return {
        label: 'Korábbi fájl, nem ellenőrzött',
        tone: 'neutral',
        downloadable: true,
      };
    default:
      return null;
  }
}

export type RegisterOutcome =
  | { kind: 'waitlisted'; message: string }
  | { kind: 'registered'; token: string; user: Record<string, unknown> }
  | { kind: 'error'; message: string };

export const WAITLIST_DEFAULT_MESSAGE =
  'Jelentkezésedet rögzítettük. Jóváhagyás után tudsz majd belépni.';

/**
 * Interprets POST /register. 202 = waitlisted (no token, no auto-login).
 * 200/201 with a token is the pre-waitlist backend, kept working so the
 * frontend can deploy before the backend. Anything else surfaces the
 * backend's own message when it sent one.
 */
export function parseRegisterOutcome(status: string, body: unknown): RegisterOutcome {
  const record = isRecord(body) ? body : null;
  const nested = record && isRecord(record.data) ? record.data : null;
  const payload = nested ?? record;

  if (status === '202' || payload?.status === 'waitlisted') {
    const message =
      (payload && typeof payload.message === 'string' && payload.message.trim() !== ''
        ? payload.message
        : null) ?? WAITLIST_DEFAULT_MESSAGE;
    return { kind: 'waitlisted', message };
  }

  if (
    (status === '200' || status === '201') &&
    payload &&
    typeof payload.access_token === 'string' &&
    isRecord(payload.user)
  ) {
    return { kind: 'registered', token: payload.access_token, user: payload.user };
  }

  if (record && isRecord(record.errors)) {
    for (const value of Object.values(record.errors)) {
      if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim() !== '') {
        return { kind: 'error', message: value[0] };
      }
    }
  }
  if (record && typeof record.message === 'string' && record.message.trim() !== '') {
    return { kind: 'error', message: record.message };
  }
  return { kind: 'error', message: 'Hiba történt a jelentkezés során.' };
}
