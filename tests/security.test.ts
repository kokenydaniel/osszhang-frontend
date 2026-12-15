import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  attachmentScanMeta,
  auditCategory,
  auditWhatLabel,
  filterAuditLogs,
  isWaitlistPending,
  normalizeAuditLogs,
  normalizeWaitlist,
  parseRegisterOutcome,
  waitlistStatusMeta,
} from '@/utils/security';

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

describe('waitlist normalization', () => {
  it('reads the contract shape inside a data envelope', () => {
    const entries = normalizeWaitlist({
      data: [
        {
          id: 3,
          name: 'Kovács Anna',
          email: 'anna@pelda.hu',
          householdName: 'Kovács család',
          status: 'pending',
          createdAt: '2026-12-15T10:00:00Z',
        },
      ],
    });
    expect(entries).toEqual([
      {
        id: 3,
        name: 'Kovács Anna',
        email: 'anna@pelda.hu',
        householdName: 'Kovács család',
        status: 'pending',
        createdAt: '2026-12-15T10:00:00Z',
      },
    ]);
    expect(isWaitlistPending(entries[0])).toBe(true);
  });

  it('also accepts a bare array with snake_case fields', () => {
    const entries = normalizeWaitlist([
      {
        id: '4',
        first_name: 'Anna',
        last_name: 'Kovács',
        email: 'anna@pelda.hu',
        household_name: 'Kovács család',
        status: 'waitlisted',
        created_at: '2026-12-15T10:00:00Z',
      },
    ]);
    expect(entries[0].name).toBe('Kovács Anna');
    expect(entries[0].householdName).toBe('Kovács család');
    expect(isWaitlistPending(entries[0])).toBe(true);
  });

  it('labels statuses in plain Hungarian', () => {
    expect(waitlistStatusMeta('pending').label).toBe('Jóváhagyásra vár');
    expect(waitlistStatusMeta('waitlisted').label).toBe('Jóváhagyásra vár');
    expect(waitlistStatusMeta('approved').label).toBe('Jóváhagyva');
    expect(waitlistStatusMeta('rejected').label).toBe('Elutasítva');
  });

  it('drops rows without an id instead of crashing', () => {
    expect(normalizeWaitlist({ data: [{ name: 'Nincs id' }, null, 'x'] })).toEqual([]);
    expect(normalizeWaitlist(null)).toEqual([]);
  });
});

describe('register outcome', () => {
  it('treats 202 as waitlisted with the backend message and no token', () => {
    expect(
      parseRegisterOutcome('202', { status: 'waitlisted', message: 'Várólistára kerültél.' }),
    ).toEqual({ kind: 'waitlisted', message: 'Várólistára kerültél.' });
  });

  it('falls back to an honest default message on 202 without one', () => {
    const outcome = parseRegisterOutcome('202', { status: 'waitlisted' });
    expect(outcome.kind).toBe('waitlisted');
    if (outcome.kind === 'waitlisted') {
      expect(outcome.message).toContain('Jóváhagyás után');
    }
  });

  it('keeps a legacy token response working while the backend rolls out', () => {
    const outcome = parseRegisterOutcome('201', {
      access_token: 'tok',
      user: { id: 1 },
    });
    expect(outcome).toEqual({ kind: 'registered', token: 'tok', user: { id: 1 } });
  });

  it('surfaces the first validation error, then the general message', () => {
    expect(
      parseRegisterOutcome('422', { errors: { email: ['Ez az e-mail már foglalt.'] } }),
    ).toEqual({ kind: 'error', message: 'Ez az e-mail már foglalt.' });
    expect(parseRegisterOutcome('500', { message: 'Szerverhiba.' })).toEqual({
      kind: 'error',
      message: 'Szerverhiba.',
    });
  });
});

describe('audit log normalization and filtering', () => {
  const body = {
    data: [
      {
        id: 1,
        actorName: 'Anna',
        action: 'budget.updated',
        subjectType: 'budget',
        subjectId: 9,
        summary: 'módosította: Élelmiszer keret',
        createdAt: '2026-12-15T09:12:00Z',
      },
      {
        id: 2,
        actorName: 'Péter',
        action: 'login',
        subjectType: null,
        subjectId: null,
        summary: '',
        createdAt: '2026-12-15T10:00:00Z',
      },
      {
        id: 3,
        actor_name: 'Anna',
        action: 'invitation.created',
        subject_type: 'household',
        subject_id: 1,
        summary: 'meghívót küldött',
        created_at: '2026-12-14T19:05:00Z',
      },
    ],
  };

  it('normalizes camelCase and snake_case, newest first', () => {
    const entries = normalizeAuditLogs(body);
    expect(entries.map((entry) => entry.id)).toEqual([2, 1, 3]);
    expect(entries[2].actorName).toBe('Anna');
    expect(entries[0].subjectType).toBeNull();
  });

  it('categorizes and filters by the preview groups', () => {
    const entries = normalizeAuditLogs(body);
    expect(entries.map(auditCategory)).toEqual(['login', 'budget', 'members']);
    expect(filterAuditLogs(entries, 'all')).toHaveLength(3);
    expect(filterAuditLogs(entries, 'budget').map((entry) => entry.id)).toEqual([1]);
    expect(filterAuditLogs(entries, 'utilities')).toEqual([]);
  });

  it('prefers the summary and humanizes bare action keys', () => {
    const entries = normalizeAuditLogs(body);
    expect(auditWhatLabel(entries[1])).toBe('módosította: Élelmiszer keret');
    expect(auditWhatLabel(entries[0])).toBe('belépett');
  });
});

describe('attachment scan labels', () => {
  it('uses the exact honest Hungarian labels', () => {
    expect(attachmentScanMeta('pending_scan')?.label).toBe('Ellenőrzésre vár');
    expect(attachmentScanMeta('scanned')?.label).toBe('Ellenőrizve');
    expect(attachmentScanMeta('rejected')?.label).toBe('Elutasítva');
    expect(attachmentScanMeta('legacy_unscanned')?.label).toBe(
      'Korábbi fájl, nem ellenőrzött',
    );
  });

  it('blocks download only while pending or rejected', () => {
    expect(attachmentScanMeta('pending_scan')?.downloadable).toBe(false);
    expect(attachmentScanMeta('rejected')?.downloadable).toBe(false);
    expect(attachmentScanMeta('scanned')?.downloadable).toBe(true);
    expect(attachmentScanMeta('legacy_unscanned')?.downloadable).toBe(true);
  });

  it('shows no pill when the backend does not send the field yet', () => {
    expect(attachmentScanMeta(undefined)).toBeNull();
    expect(attachmentScanMeta(null)).toBeNull();
    expect(attachmentScanMeta('something-else')).toBeNull();
  });
});

describe('security step wiring', () => {
  it('register page explains the waitlist and never auto-logs in on 202', () => {
    const page = read('src/app/(auth)/register/page.tsx');
    expect(page).toContain('jóváhagyás után lehet belépni');
    expect(page).toContain('Meghívóval azonnal csatlakozhatsz');
    expect(page).toContain("result.status === 'waitlisted'");
    expect(page).toContain('Jelentkezés elküldése');
    expect(page).not.toContain('Háztartás létrehozása');
  });

  it('waitlist and audit panels are collapsed by default', () => {
    const waitlist = read('src/components/admin/waitlist-panel.tsx');
    const audit = read('src/components/settings/household/audit-log-panel.tsx');
    expect(waitlist).not.toContain('defaultOpen');
    expect(audit).not.toContain('defaultOpen');
    expect(audit).toContain('useState(false)');
    expect(waitlist).toContain('ConfirmModal');
    expect(waitlist).toContain('Üres a várólista');
    expect(audit).toContain('Még üres a napló');
  });

  it('clients hit the contract endpoints', () => {
    const admin = read('src/lib/api-client/clients/admin-client.ts');
    const security = read('src/lib/api-client/clients/security-client.ts');
    expect(admin).toContain('/waitlist`');
    expect(admin).toContain('/waitlist/${id}/approve`');
    expect(admin).toContain('/waitlist/${id}/reject`');
    expect(security).toContain("getJson('audit-logs')");
  });

  it('dependabot watches npm weekly', () => {
    const dependabot = read('.github/dependabot.yml');
    expect(dependabot).toContain('package-ecosystem: "npm"');
    expect(dependabot).toContain('interval: "weekly"');
  });

  it('attachment rows render the scan pill through the shared row', () => {
    const row = read('src/components/attachments/attachment-file-row.tsx');
    expect(row).toContain('AttachmentScanPill');
    expect(row).toContain('downloadBlocked');
  });
});
