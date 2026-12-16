import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? sourceFiles(path) : [path];
  });
}

describe('blue design system', () => {
  it('uses the approved blue tokens and semantic colours', () => {
    const globals = read('src/app/globals.css');
    expect(globals).toContain('--background: #F2F5F9');
    expect(globals).toContain('--foreground: #13233B');
    expect(globals).toContain('--primary: #1673C4');
    expect(globals).toContain('--accent: #E3EEF9');
    expect(globals).toContain('--border: #D9E2EF');
    expect(read('src/components/design/hero-card.tsx')).toContain('bg-[#0B3D6E]');
  });

  it('has no legacy purple palette left in app source', () => {
    const legacy = /#(?:6D5DF6|5748D6|211D33|6E6A82|E6E3F2|EFEDFD|F4F2FE|FAF9FF)/i;
    const offenders = sourceFiles('src')
      .filter((path) => /\.(?:ts|tsx|css)$/.test(path))
      .filter((path) => legacy.test(read(path)));
    expect(offenders).toEqual([]);
  });

  it('uses the roof mark and blue PWA theme without renaming the app', () => {
    expect(read('src/components/layout/app-logo.tsx')).toContain('M8 21 L20 10 L32 21');
    expect(read('src/components/layout/pwa-icon.tsx')).toContain("background: '#0B3D6E'");
    expect(read('src/app/manifest.ts')).toContain("theme_color: '#0B3D6E'");
    expect(read('src/config/config.ts')).toContain("appName: 'Összhang'");
    expect(read('src/config/config.ts')).toContain("tagline: 'Minden pénzügyed, egy helyen.'");
  });
});
