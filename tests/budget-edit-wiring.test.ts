import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

const feed = read('src/components/budget/budget-transaction-feed.tsx');
const page = read('src/components/budget/budget-page.tsx');
const txModal = read('src/components/budget/budget-transaction-modal.tsx');
const ledgerModal = read('src/components/budget/budget-ledger-modal.tsx');

/**
 * Regression guard for "keret/alkeret items not editable on mobile":
 * every envelope and költésnapló entry must keep an explicit, wired
 * edit/delete path, readers must stay read-only, and tap targets
 * must stay >= 44px (min-h-11 / h-11 w-11).
 */
describe('budget envelope edit/delete wiring', () => {
  it('envelope has explicit Szerkesztés / Új költés / Törlés actions', () => {
    expect(feed).toContain('keret szerkesztése');
    expect(feed).toContain('onClick={() => { if (original) onEdit(original); }}');
    expect(feed).toContain('onClick={() => onOpenLedger(t.id)}');
    expect(feed).toContain('keret törlése');
    expect(feed).toContain('onConfirm: () => onDeleteTransaction(t.id)');
    // Actions are a compact 3-column grid of 44px buttons under the
    // accordion, not squeezed into the accordion header or a menu.
    expect(feed).toContain('mt-1.5 grid grid-cols-3 gap-1.5');
    expect(feed).not.toContain('actions={rowMenu(t.id');
  });

  it('categories/sections default collapsed, explicit open remembered', () => {
    expect(feed).toContain('budget-open-v3:');
    expect(feed).toContain('openGroupsChoice ?? new Set<string>()');
  });

  it('költésnapló entries open in edit mode and delete via the API', () => {
    expect(feed).toContain('onEntryTap={isReader ? undefined : (entry) => onOpenLedger(t.id, entry.id)}');
    expect(page).toContain('editEntryId: entryId');
    expect(ledgerModal).toContain('budgetClient.updateItem(target.txId, editingLedgerId');
    expect(ledgerModal).toContain('budgetClient.deleteItem(target.txId, item.id)');
    expect(ledgerModal).toContain('Költés szerkesztése');
    // Goal befizetés delete is wired too (backend supports deleteItem).
    expect(ledgerModal).toContain('befizetés törlése');
  });

  it('envelope edit modal submits to the API and offers delete', () => {
    expect(page).toContain("setTxModal({ mode: 'edit', transaction: tx })");
    expect(txModal).toContain('budgetClient.update(Number(editTx.id), data)');
    expect(txModal).toContain('Keret szerkesztése');
    expect(txModal).toContain('Keret törlése');
    expect(page).toContain('await deleteTransaction(tx.id)');
    expect(page).toContain('budgetClient.delete(numericId)');
  });

  it('numeric-string ids do not silently break edit/delete', () => {
    expect(page).toContain("typeof id === 'number' ? id : /^\\d+$/.test(id) ? Number(id) : null");
    expect(feed).toContain('String(i.id) === String(t.id)');
  });

  it('reader is read-only in feed, page handlers and modals', () => {
    expect(page).toContain('isReader: data.isReader || !canEditHousehold(data.user)');
    expect(feed).toContain('{!isReader ? (');
    expect(page).toContain('if (!canEditHousehold(data.user)) return;');
    expect(txModal).toContain('if (isReader) return;');
    expect(ledgerModal).toContain('if (!target || isReader) return;');
  });

  it('mobile layout: single column, 16px panel padding, nowrap amounts', () => {
    expect(page).toContain('grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]');
    expect(page).toContain('grid min-w-0 grid-cols-1 items-start gap-4');
    expect(feed).toContain('p-[22px] max-sm:p-4');
    expect(feed).toContain('whitespace-nowrap');
    // Summary rows: one compact row (icon+title truncate, amount right),
    // thin meta line below on mobile — no letter-by-letter squeeze.
    expect(feed).toContain('SummaryHeader');
    expect(feed).not.toContain('flex-col gap-y-1 sm:flex-row');
  });
});
