import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  detailGroupsByProperty,
  detailUtilityServiceGroups,
  filterDetailGroups,
  groupUtilityServices,
} from '@/calculations/utility-services';
import {
  defaultKeepBill,
  isLikelyDuplicatePair,
  likelyDuplicatePartners,
  normalizeBillTypeName,
} from '@/calculations/utility-duplicates';
import type { Meter } from '@/types/meters';
import type { UtilityBill, UtilityService } from '@/types/utilities';

const read = (relative: string) => readFileSync(path.resolve(__dirname, '..', relative), 'utf8');
const bill = (overrides: Partial<UtilityBill>): UtilityBill => ({
  id: 1, type: 'Gáz', total: 21493, dueDate: '2026-12-28', paidDate: null,
  paidBy: null, paidByUserId: null, splitRule: 'shared', partnerSharePercent: 50,
  ...overrides,
});
const meter = (overrides: Partial<Meter>): Meter => ({
  id: 1, name: 'Gázóra', icon: 'flame', unit: 'm³', location: 'Otthon', readings: [],
  ...overrides,
});
const service = (overrides: Partial<UtilityService>): UtilityService => ({
  id: 10, name: 'Gáz', serviceType: 'gas', propertyLabel: 'Otthon', meterIds: [], billIds: [],
  ...overrides,
});

describe('detail selector groups', () => {
  it('excludes every legacy bill-name variant, typo and negative credit', () => {
    const groups = groupUtilityServices(
      [service({ meterIds: [1] })],
      [meter({}), meter({ id: 2, name: 'Vízóra', icon: 'droplets' })],
      [
        bill({ id: 1, type: 'Vz', total: 3000 }),
        bill({ id: 2, type: 'Víz', total: -1500 }),
        bill({ id: 3, type: 'Gáz számla' }),
        bill({ id: 4, type: 'gaz' }),
        bill({ id: 5, type: 'Kuka', total: 4000 }),
        bill({ id: 6, type: 'Biztosítás', total: 9000 }),
      ],
      { defaultPropertyLabel: 'Otthon' },
    );
    const detail = detailUtilityServiceGroups(groups);
    expect(detail.map((group) => group.label)).toEqual(['Otthon · Gáz', 'Otthon · Vízóra']);
    expect(detail.every((group) => group.service != null || group.meters.length > 0)).toBe(true);
  });

  it('dedupes Otthon Gáz service vs legacy bill group into one entry', () => {
    const groups = groupUtilityServices(
      [service({ meterIds: [1], billIds: [1] })],
      [meter({})],
      [
        bill({ id: 1, serviceId: 10, meterId: 1, documentExtractionId: 7 }),
        bill({ id: 2, dueDate: '2026-12-30', paidDate: '2026-12-12', paidBy: 'household', paidByUserId: 1 }),
      ],
      { defaultPropertyLabel: 'Otthon' },
    );
    const detail = detailUtilityServiceGroups(groups);
    expect(detail).toHaveLength(1);
    expect(detail[0].service?.id).toBe(10);
    // The unlinked legacy bill is not pulled in by name similarity.
    expect(detail[0].bills.map((item) => item.id)).toEqual([1]);
  });

  it('merges identical configured services when one is empty or ids overlap, not when disjoint', () => {
    const emptyTwin = groupUtilityServices(
      [service({ id: 10, meterIds: [1], billIds: [1] }), service({ id: 11 })],
      [meter({})],
      [bill({ id: 1, serviceId: 10 })],
    );
    const mergedEmpty = detailUtilityServiceGroups(emptyTwin);
    expect(mergedEmpty).toHaveLength(1);
    expect(mergedEmpty[0].meters.map((item) => item.id)).toEqual([1]);
    expect(mergedEmpty[0].bills.map((item) => item.id)).toEqual([1]);

    const overlapping = groupUtilityServices(
      [service({ id: 10, billIds: [1] }), service({ id: 11, billIds: [1, 2] })],
      [],
      [bill({ id: 1 }), bill({ id: 2, dueDate: '2026-11-28' })],
    );
    const mergedOverlap = detailUtilityServiceGroups(overlapping);
    expect(mergedOverlap).toHaveLength(1);
    expect(mergedOverlap[0].bills.map((item) => item.id).sort()).toEqual([1, 2]);

    const disjoint = groupUtilityServices(
      [service({ id: 10, meterIds: [1] }), service({ id: 11, meterIds: [2] })],
      [meter({ id: 1 }), meter({ id: 2, name: 'Másik gázóra' })],
      [],
    );
    expect(detailUtilityServiceGroups(disjoint)).toHaveLength(2);
  });

  it('merges an empty configured service with the identically named meter display', () => {
    const groups = groupUtilityServices(
      [service({ id: 10, name: 'Gázóra' })],
      [meter({})],
      [bill({ id: 1, meterId: 1, documentExtractionId: 7 })],
    );
    const detail = detailUtilityServiceGroups(groups);
    expect(detail).toHaveLength(1);
    expect(detail[0].service?.id).toBe(10);
    expect(detail[0].meters.map((item) => item.id)).toEqual([1]);
    expect(detail[0].bills.map((item) => item.id)).toEqual([1]);
  });

  it('meter group includes bills the user attached via meterId, without mutating input', () => {
    const groups = groupUtilityServices(
      [],
      [meter({})],
      [
        bill({ id: 1, meterId: 1, documentExtractionId: 7 }),
        bill({ id: 2, dueDate: '2026-12-30', paidDate: '2026-12-12', paidBy: 'household', paidByUserId: 1 }),
      ],
      { defaultPropertyLabel: 'Otthon' },
    );
    const detail = detailUtilityServiceGroups(groups);
    expect(detail).toHaveLength(1);
    expect(detail[0].label).toBe('Otthon · Gázóra');
    expect(detail[0].bills.map((item) => item.id)).toEqual([1]);
    // Full grouping (bills-tab labels/agent) is untouched.
    expect(groups.find((group) => group.key === 'meter:1')?.bills).toEqual([]);
  });

  it('never merges a partial participant separate bill into the home contract', () => {
    const groups = groupUtilityServices(
      [service({ id: 10, name: 'Villany', serviceType: 'electricity', meterIds: [1], billIds: [1] })],
      [
        meter({ id: 1, name: 'Villanyóra', icon: 'zap', unit: 'kWh' }),
        meter({ id: 2, name: 'Villanyóra', icon: 'zap', unit: 'kWh' }),
      ],
      [
        bill({ id: 1, type: 'Villany', total: 12000, serviceId: 10, meterId: 1 }),
        bill({
          id: 2, type: 'Villany', total: 8000, meterId: 2,
          splitRule: 'partner-private', privateOwnerUserId: 3,
        }),
        bill({
          id: 3, type: 'Külön villany', total: 7000,
          splitRule: 'partner-private', privateOwnerUserId: 3,
        }),
      ],
      { defaultPropertyLabel: 'Otthon', members: [{ id: 3, name: 'Külön személy' }] },
    );
    const detail = detailUtilityServiceGroups(groups);
    expect(detail).toHaveLength(2);
    expect(detail.find((group) => group.service?.id === 10)?.bills.map((item) => item.id)).toEqual([1]);
    expect(detail.find((group) => group.meters[0]?.id === 2)?.bills.map((item) => item.id)).toEqual([2]);
    expect(detail.flatMap((group) => group.bills.map((item) => item.id))).not.toContain(3);
  });

  it('groups by property for optgroup and searches accent-insensitively', () => {
    const groups = groupUtilityServices(
      [],
      [
        meter({ id: 1 }),
        meter({ id: 2, name: 'Vízóra', icon: 'droplets', location: 'Nyaraló' }),
        meter({ id: 3, name: 'Villanyóra', icon: 'zap', unit: 'kWh', location: 'Nyaraló' }),
      ],
      [],
    );
    const detail = detailUtilityServiceGroups(groups);
    expect(detailGroupsByProperty(detail).map((bucket) => [
      bucket.propertyLabel,
      bucket.groups.map((group) => group.contractLabel),
    ])).toEqual([
      ['Otthon', ['Gázóra']],
      ['Nyaraló', ['Vízóra', 'Villanyóra']],
    ]);
    expect(filterDetailGroups(detail, 'gaz').map((group) => group.contractLabel)).toEqual(['Gázóra']);
    expect(filterDetailGroups(detail, 'otthon viz').map((group) => group.contractLabel)).toEqual([]);
    expect(filterDetailGroups(detail, 'nyaraló').map((group) => group.contractLabel))
      .toEqual(['Vízóra', 'Villanyóra']);
  });
});

describe('likely duplicate detection', () => {
  const decemberDoc = bill({ id: 1, meterId: 1, documentExtractionId: 7 });
  const decemberPaid = bill({
    id: 2, dueDate: '2026-12-30', paidDate: '2026-12-12',
    paidBy: 'household', paidByUserId: 1,
  });

  it('flags the two December Gáz 21493 bills and keeps the document+meter one by default', () => {
    expect(isLikelyDuplicatePair(decemberDoc, decemberPaid)).toBe(true);
    const partners = likelyDuplicatePartners([decemberDoc, decemberPaid, bill({ id: 3, type: 'Víz', total: 21493 })]);
    expect(partners.get(1)?.map((item) => item.id)).toEqual([2]);
    expect(partners.get(2)?.map((item) => item.id)).toEqual([1]);
    expect(partners.has(3)).toBe(false);
    expect(defaultKeepBill(decemberPaid, decemberDoc).id).toBe(1);
  });

  it('defaults to the paid one when neither has document+meter', () => {
    const unpaid = bill({ id: 1 });
    const paid = bill({ id: 2, dueDate: '2026-12-30', paidDate: '2026-12-12', paidByUserId: 1 });
    expect(defaultKeepBill(unpaid, paid).id).toBe(2);
    const docOnly = bill({ id: 3, documentExtractionId: 9 });
    expect(defaultKeepBill(docOnly, paid).id).toBe(2);
  });

  it('normalizes name variants but not different properties', () => {
    expect(normalizeBillTypeName('  GÁZ ')).toBe('gaz');
    expect(isLikelyDuplicatePair(bill({ id: 1, type: 'Gaz' }), bill({ id: 2 }))).toBe(true);
    expect(isLikelyDuplicatePair(bill({ id: 1, type: 'Nyaraló gáz' }), bill({ id: 2 }))).toBe(false);
  });

  it('requires same total and same due month or overlapping period', () => {
    expect(isLikelyDuplicatePair(bill({ id: 1 }), bill({ id: 2, total: 21494 }))).toBe(false);
    expect(isLikelyDuplicatePair(bill({ id: 1 }), bill({ id: 2, dueDate: '2027-01-28' }))).toBe(false);
    expect(isLikelyDuplicatePair(
      bill({ id: 1, periodStart: '2026-11-15', periodEnd: '2026-12-14' }),
      bill({ id: 2, dueDate: '2027-01-05', periodStart: '2026-12-01', periodEnd: '2026-12-31' }),
    )).toBe(true);
    expect(isLikelyDuplicatePair(bill({ id: 1, total: 0 }), bill({ id: 2, total: 0 }))).toBe(false);
  });

  it('never flags provably different contracts or bearers', () => {
    expect(isLikelyDuplicatePair(
      bill({ id: 1, serviceId: 10 }), bill({ id: 2, serviceId: 11 }),
    )).toBe(false);
    expect(isLikelyDuplicatePair(
      bill({ id: 1, meterId: 1 }), bill({ id: 2, meterId: 2 }),
    )).toBe(false);
    expect(isLikelyDuplicatePair(
      bill({ id: 1, type: 'Villany' }),
      bill({ id: 2, type: 'Villany', splitRule: 'partner-private', privateOwnerUserId: 3 }),
    )).toBe(false);
    expect(isLikelyDuplicatePair(
      bill({ id: 1, type: 'Villany', splitRule: 'partner-private', privateOwnerUserId: 3 }),
      bill({ id: 2, type: 'Villany', splitRule: 'partner-private', privateOwnerUserId: 4 }),
    )).toBe(false);
  });
});

describe('duplicate merge and selector UI wiring', () => {
  it('selector uses detail groups, optgroup, search over 8, label-only at most 1', () => {
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain('detailUtilityServiceGroups(groups)');
    expect(home).toContain('detailGroups.find((group) => group.serviceType === validTypeParam)');
    expect(home).toContain('<optgroup');
    expect(home).toContain('detailGroups.length > 8');
    expect(home).toContain('detailGroups.length > 1');
    expect(home).toContain('detailGroups.length === 1');
    expect(home).not.toContain('hozzárendelésre vár');
    expect(home).not.toContain('összekapcsolásra vár');
  });

  it('merge is editor-only with exact confirm and undo texts', () => {
    const table = read('src/components/utilities/bills-table/bills-table.tsx');
    const modal = read('src/components/utilities/bills-table/duplicate-merge-modal.tsx');
    const content = read('src/components/utilities/utilities-page-content.tsx');
    expect(content).toContain('canMergeDuplicates={canEdit}');
    expect(table).toContain('Lehetséges duplikáció');
    expect(table).toContain('Egyesítés…');
    expect(table).toContain('canMergeDuplicates && duplicatePartners');
    expect(modal).toContain('Egyesítem, a másikat törlöm');
    expect(modal).toContain('Visszavonás');
    expect(modal).toContain('Számladokumentum csatolva');
    expect(modal).toContain('Óra csatolva');
    expect(modal).toContain('type="radio"');
  });

  it('client calls the merge and undo endpoints with explicit confirm', () => {
    const client = read('src/lib/api-client/clients/utilities-client.ts');
    expect(client).toContain('mergeDuplicate(');
    expect(client).toContain('/merge-duplicate');
    expect(client).toContain('{ duplicateId, confirm: true }');
    expect(client).toContain('undoDuplicateMerge(');
    expect(client).toContain('/merges/${mergeId}/undo');
  });
});
