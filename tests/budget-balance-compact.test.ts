import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('compact budget balance card', () => {
  it('keeps why-balance in a modal, not as a budget page section', () => {
    const page = read('src/components/budget/budget-page.tsx');
    const panel = read('src/components/budget/budget-balance-panel.tsx');
    expect(page).not.toContain('BudgetMoneyExplanationPanel');
    expect(panel).toContain('Miért ennyi?');
    expect(panel).toContain('<Modal');
    expect(panel).toContain('BudgetMoneyExplanationContent');
  });

  it('shows dynamic bank name only in the status pill on the card', () => {
    const panel = read('src/components/budget/budget-balance-panel.tsx');
    const bank = read('src/components/bank/bank-sync-panel.tsx');
    expect(panel).not.toContain('aspspName');
    expect(panel).not.toContain('A számítások a banki egyenlegből indulnak');
    expect(bank).not.toContain('>Bank</dt>');
    expect(bank).toContain('Részletek');
    expect(bank).toContain('Kézi egyenleg használata');
    expect(bank).toContain('Kapcsolat bontása');
    expect(bank).toContain('Szinkronizálás most');
  });
});
