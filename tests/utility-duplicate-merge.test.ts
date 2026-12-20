import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mergeErrorMessage } from '@/lib/api-client/clients/utilities-client';

const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, '..', relative), 'utf8');

describe('duplicate merge documents and errors', () => {
  it('shows every attached document count, not only the primary link', () => {
    const modal = read('src/components/utilities/bills-table/duplicate-merge-modal.tsx');
    expect(modal).toContain('bill.documentCount');
    expect(modal).toContain('számladokumentum csatolva');
    expect(modal).toContain('csatolt dokumentumok és az óra');
    expect(modal).not.toContain('külön számladokumentum tartozik');
  });

  it('extracts a visible Hungarian error from message and validation bodies', () => {
    expect(mergeErrorMessage({ message: 'A két tétel két különböző órához tartozik.' }))
      .toBe('A két tétel két különböző órához tartozik.');
    expect(mergeErrorMessage({ errors: { confirm: ['Erősítsd meg az egyesítést.'] } }))
      .toBe('Erősítsd meg az egyesítést.');
    expect(mergeErrorMessage(null)).toContain('Mindkét tétel megmaradt');
    expect(mergeErrorMessage({})).toContain('Mindkét tétel megmaradt');
  });

  it('scrolls and focuses the merge error instead of staying silent', () => {
    const modal = read('src/components/utilities/bills-table/duplicate-merge-modal.tsx');
    expect(modal).toContain('role="alert"');
    expect(modal).toContain('aria-live="assertive"');
    expect(modal).toContain('scrollIntoView');
    expect(modal).toContain('errorRef.current?.focus');
  });
});
