import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveProgressToneClass } from '../src/components/design/ProgressBar';

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('semantic progress colours', () => {
  it('frame: blue inside, orange near, red only when over', () => {
    expect(resolveProgressToneClass('frame', 61, 100)).toContain('#1673C4');
    expect(resolveProgressToneClass('frame', 83, 100)).toContain('#E8890C');
    expect(resolveProgressToneClass('frame', 100, 100)).toContain('#E8890C');
    expect(resolveProgressToneClass('frame', 101, 100)).toContain('#DE3B4B');
  });

  it('completion: fully paid is green, never red', () => {
    expect(resolveProgressToneClass('completion', 41747, 41747)).toContain('#1E9E6A');
    expect(resolveProgressToneClass('completion', 50, 100)).toContain('#1673C4');
  });

  it('goal: reached target is green', () => {
    expect(resolveProgressToneClass('goal', 100, 100)).toContain('#1E9E6A');
    expect(resolveProgressToneClass('goal', 120, 100)).toContain('#1E9E6A');
  });
});

describe('compact budget page (approved preview)', () => {
  const page = read('src/components/budget/budget-page.tsx');
  const feed = read('src/components/budget/budget-transaction-feed.tsx');
  const accordion = read('src/components/design/sub-envelope-accordion.tsx');
  const missed = read('src/components/budget/budget-missed-income-banner.tsx');

  it('has no További mutatók section or expand-all row', () => {
    expect(page).not.toContain('>További mutatók<');
    expect(feed).not.toContain('Összes kinyitása');
    expect(feed).not.toContain('Összes becsukása');
  });

  it('category pill says Kész / Túllépve in words, bar tone is semantic', () => {
    expect(feed).toContain("'✓ Kész'");
    expect(feed).toContain("'Túllépve'");
    expect(feed).toContain("'Közel a kerethez'");
    expect(feed).toContain("tone={allEnvelopes ? 'frame' : groupOverdue > 0 ? 'danger' : 'completion'}");
    expect(feed).toContain('keretek › költésnapló');
  });

  it('frame actions are icon buttons and menus, no text button row', () => {
    expect(feed).not.toContain('grid grid-cols-3');
    expect(accordion).toContain('aria-label={addLabel}');
    expect(accordion).toContain('Keret műveletei');
    expect(accordion).toContain('Keret törlése');
    expect(accordion).toContain('Nyugta / csatolmányok');
    expect(accordion).not.toContain('saját költésnapló');
  });

  it('missed income is a compact line with modal details', () => {
    expect(missed).toContain('Részletek');
    expect(missed).toContain('<Modal');
    expect(missed).not.toContain('AccentPanel');
  });

  it('delete confirms name the item and warn about attachments', () => {
    expect(feed).toContain('A csatolt nyugta képe is törlődik');
    expect(read('src/components/budget/budget-ledger-modal.tsx')).toContain(
      'A csatolt nyugta képe is törlődik',
    );
  });
});
