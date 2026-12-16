import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) =>
  readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

const feed = read('src/components/budget/budget-transaction-feed.tsx');
const page = read('src/components/budget/budget-page.tsx');
const txModal = read('src/components/budget/budget-transaction-modal.tsx');
const ledgerModal = read('src/components/budget/budget-ledger-modal.tsx');
const accordion = read('src/components/design/sub-envelope-accordion.tsx');

/**
 * Regression guard for "keret/alkeret items not editable on mobile":
 * every envelope and költésnapló entry must keep an explicit, wired
 * edit/delete path, readers must stay read-only, and tap targets
 * must stay >= 44px (min-h-11 / h-11 w-11).
 */
describe('budget envelope edit/delete wiring', () => {
  it('envelope has explicit Szerkesztés / Új költés / Törlés actions', () => {
    // Approved compact preview: small + icon in the frame header for
    // Új költés, edit/delete in the header ... menu (icon + label),
    // all 44px targets with aria-labels. No text button row.
    expect(feed).toContain('addLabel={`Új költés a ${t.description} keretbe`}');
    expect(feed).toContain('onAdd={isReader ? undefined : () => onOpenLedger(t.id)}');
    expect(feed).toContain('onEdit={!isReader && original ? () => onEdit(original) : undefined}');
    expect(feed).toContain("title: 'Keret törlése'");
    expect(feed).toContain('onConfirm: () => onDeleteTransaction(t.id)');
    expect(feed).not.toContain('grid grid-cols-3');
    expect(accordion).toContain('aria-label={addLabel}');
    expect(accordion).toContain('keret műveletei');
    expect(accordion).toContain('h-11 w-11');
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
    expect(feed).toContain('onAdd={isReader ? undefined');
    expect(feed).toContain('onEntryDelete={');
    expect(feed).toContain('isReader || !onDeleteLedgerEntry');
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
