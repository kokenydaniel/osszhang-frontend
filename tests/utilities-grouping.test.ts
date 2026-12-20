import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildAnnualUtilitySeries,
  groupUtilityServices,
  isInternetUtilityName,
  suggestUtilityAssignment,
  utilityPropertyLabels,
} from '@/calculations/utility-services';
import { computeMultiSettlement } from '@/calculations/utility-split';
import { utilityVisual } from '@/components/utilities/utility-visual';
import { Trash2 } from 'lucide-react';
import type { Meter } from '@/types/meters';
import type { UtilityBill, UtilityService } from '@/types/utilities';

const read = (relative: string) => readFileSync(path.resolve(__dirname, '..', relative), 'utf8');
const bill = (overrides: Partial<UtilityBill>): UtilityBill => ({
  id: 1, type: 'Víz', total: 1000, dueDate: '2026-12-10', paidDate: '2026-12-09',
  paidBy: 'household', paidByUserId: 1, splitRule: 'shared', partnerSharePercent: 50,
  ...overrides,
});
const meter = (overrides: Partial<Meter>): Meter => ({
  id: 1, name: 'Vízmérő', icon: 'droplets', unit: 'm³', location: 'Otthon', readings: [],
  ...overrides,
});
const service = (overrides: Partial<UtilityService>): UtilityService => ({
  id: 10, name: 'Víz', serviceType: 'water', propertyLabel: 'Otthon', meterIds: [], billIds: [],
  ...overrides,
});

describe('property and contract grouping', () => {
  it('shows no solar group without solar data, and shows it after creation', () => {
    expect(groupUtilityServices([], [meter({})], [bill({})]).some((g) => g.serviceType === 'solar')).toBe(false);
    const solar = service({ id: 11, name: 'Napelem', serviceType: 'solar' });
    expect(groupUtilityServices([solar], [], []).some((g) => g.serviceType === 'solar')).toBe(true);
  });

  it('never merges home and holiday legacy bills or meters by type', () => {
    const groups = groupUtilityServices([], [
      meter({ id: 1, location: 'Otthon' }),
      meter({ id: 2, location: 'Nyaraló' }),
    ], [
      bill({ id: 1, type: 'Víz' }),
      bill({ id: 2, type: 'Nyaraló víz' }),
      bill({ id: 3, type: 'Csatorna' }),
      bill({ id: 4, type: 'Nyaraló csatorna' }),
    ], { locationGroups: [{ name: 'Otthon', locations: ['Otthon'] }, { name: 'Nyaraló', locations: ['Nyaraló'] }] });
    expect(groups.filter((g) => g.meters.length > 0)).toHaveLength(2);
    expect(groups.filter((g) => g.bills.length > 0)).toHaveLength(4);
    expect(utilityPropertyLabels(groups)).toContain('Otthon');
    expect(utilityPropertyLabels(groups)).toContain('Nyaraló');
    expect(groups.every((g) => g.bills.length <= 1 && g.meters.length <= 1)).toBe(true);
  });

  it('keeps a separate person electricity and trash contracts separate', () => {
    const groups = groupUtilityServices([], [], [
      bill({ id: 1, type: 'Villany' }),
      bill({ id: 2, type: 'Villany', splitRule: 'partner-private', privateOwnerUserId: 3 }),
      bill({ id: 3, type: 'Kuka' }),
      bill({ id: 4, type: 'Nyaraló kuka' }),
      bill({ id: 5, type: 'Kuka', splitRule: 'partner-private', privateOwnerUserId: 3 }),
      bill({ id: 6, type: 'Biztosítás' }),
      bill({ id: 7, type: 'Közös költség' }),
    ], { members: [{ id: 3, name: 'Külön személy' }] });
    expect(groups).toHaveLength(7);
    expect(groups.find((g) => g.bills[0]?.id === 2)?.contractLabel).toContain('Külön személy');
    expect(utilityVisual('Kuka').icon).toBe(Trash2);
    expect(utilityVisual('Szelektív hulladék').icon).toBe(Trash2);
  });

  it('excludes internet from utilities grouping and settlement', () => {
    expect(isInternetUtilityName('Internet')).toBe(true);
    const groups = groupUtilityServices(
      [service({ id: 12, name: 'Internet', serviceType: 'other' })],
      [],
      [bill({ id: 8, type: 'Internet' }), bill({ id: 9, type: 'Kuka' })],
    );
    expect(groups.map((g) => g.contractLabel)).toEqual(['Kuka']);
    const settlement = computeMultiSettlement(
      [bill({ id: 8, type: 'Internet' }), bill({ id: 9, type: 'Kuka' })],
      { members: [{ id: 1, name: 'Egy' }, { id: 2, name: 'Kettő' }], partnerId: 2, defaultParticipants: [{ userId: 1, percent: 50 }, { userId: 2, percent: 50 }] } as never,
    );
    expect(settlement.breakdown.map((entry) => entry.billId)).toEqual([9]);
  });

  it('annual chart uses only the selected contract records', () => {
    const home = buildAnnualUtilitySeries([], [bill({ id: 1, total: 1000 })], 2026);
    const holiday = buildAnnualUtilitySeries([], [bill({ id: 2, type: 'Nyaraló víz', total: 3000 })], 2026);
    expect(home[11].cost).toBe(1000);
    expect(holiday[11].cost).toBe(3000);
  });

  it('suggests assignment only on exact property/name match, never type alone', () => {
    const groups = groupUtilityServices(
      [service({ id: 10, propertyLabel: 'Otthon' }), service({ id: 11, propertyLabel: 'Nyaraló' })],
      [meter({ id: 5, location: 'Nyaraló' })],
      [bill({ id: 6, type: 'Víz' })],
      { locationGroups: [{ name: 'Nyaraló', locations: ['Nyaraló'] }] },
    );
    const pendingMeter = groups.find((g) => g.key === 'pending-meter:5')!;
    expect(suggestUtilityAssignment(pendingMeter, groups)?.label).toContain('Nyaraló');
    const pendingBill = groups.find((g) => g.bills[0]?.id === 6)!;
    // Exact name matches two contracts, so it stays uncertain.
    expect(suggestUtilityAssignment(pendingBill, groups)).toBeNull();
  });
});

describe('document upload and assignment UI', () => {
  it('propagates exact server errors and converts phone images', () => {
    const modal = read('src/components/utilities/unified/document-extract-modal.tsx');
    const client = read('src/lib/api-client/clients/utilities-client.ts');
    expect(client).toContain('extractDocumentDetailed');
    expect(client).toContain('validationMessage');
    expect(modal).toContain('createImageBitmap');
    expect(modal).toContain('image/heic');
    expect(modal).toContain('A havi kereted nem fogyott');
    expect(modal).toContain('Ingatlan és szerződés');
    expect(modal).toContain('Hozzárendelésre vár');
    expect(modal).toContain('költségvetés Telekom részében');
    expect(modal).toContain('Számlák és elszámolás nézetben találod');
  });

  it('selector renders only existing groups, property first when several', () => {
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain('aria-label="Ingatlan választó"');
    expect(home).not.toContain('UTILITY_SERVICE_TYPES.map((type) => {');
    expect(home).toContain('hozzárendelésre vár');
  });
});


describe('existing meter and bill inventory stays separate', () => {
  it('keeps five meters and ten exact bill contracts apart without solar or internet', () => {
    const meters = [
      meter({ id: 1, name: 'Gázóra', location: 'Otthon' }), meter({ id: 2, name: 'Villanyóra', location: 'Otthon' }),
      meter({ id: 3, name: 'Vízóra', location: 'Otthon' }), meter({ id: 4, name: 'Vízóra', location: 'Nyaraló' }),
      meter({ id: 5, name: 'Villanyóra', location: 'Nyaraló' }),
    ];
    const names = ['Saját villany', 'Külön villany', 'Lakásbiztosítás', 'Csatorna', 'Víz', 'Nyaraló csatorna', 'Nyaraló víz', 'Gáz', 'Külön kuka', 'Saját kuka'];
    const bills = names.map((type, index) => bill({ id: index + 1, type, total: 1000 + index }));
    const groups = groupUtilityServices([], meters, bills);
    expect(groups.filter((g) => g.meters.length > 0)).toHaveLength(5);
    expect(groups.filter((g) => g.bills.length > 0)).toHaveLength(10);
    expect(groups.some((g) => g.serviceType === 'solar')).toBe(false);
    expect(groups.map((g) => g.contractLabel)).not.toContain('Internet');
    expect(groups.find((g) => g.contractLabel === 'Külön villany')?.bills).toHaveLength(1);
    expect(groups.find((g) => g.contractLabel === 'Saját villany')?.bills).toHaveLength(1);
  });
});

describe('simple first screen and property labels', () => {
  it('bundled location group does not merge distinct properties', () => {
    const groups = groupUtilityServices([], [
      meter({ id: 1, name: 'Vízóra', location: 'Otthon' }),
      meter({ id: 2, name: 'Vízóra', location: 'Nyaraló' }),
    ], [
      bill({ id: 1, type: 'Víz' }),
      bill({ id: 2, type: 'Nyaraló víz' }),
      bill({ id: 3, type: 'Külön villany', splitRule: 'partner-private', privateOwnerUserId: 3 }),
    ], {
      locationGroups: [{ name: 'Otthon', locations: ['Otthon', 'Nyaraló'] }],
      defaultPropertyLabel: 'Otthon',
      members: [{ id: 3, name: 'Külön személy' }],
    });
    expect(utilityPropertyLabels(groups).sort()).toEqual(['Nyaraló', 'Otthon']);
    expect(groups.find((g) => g.meters[0]?.id === 2)?.label).toBe('Nyaraló · Vízóra');
    expect(groups.find((g) => g.bills[0]?.id === 2)?.label).toBe('Nyaraló · Nyaraló víz');
    expect(groups.find((g) => g.bills[0]?.id === 1)?.label).toBe('Otthon · Víz');
    expect(groups.find((g) => g.bills[0]?.id === 3)?.propertyLabel).toBe('Otthon');
  });

  it('name variant bill suggests the meter contract at same property', () => {
    const groups = groupUtilityServices([], [
      meter({ id: 1, name: 'Gázóra', location: 'Otthon', unit: 'm³' }),
    ], [
      bill({ id: 1, type: 'Gáz' }),
      bill({ id: 2, type: 'Gáz - Május' }),
    ], { defaultPropertyLabel: 'Otthon' });
    const variant = groups.find((g) => g.contractLabel === 'Gáz - Május')!;
    expect(suggestUtilityAssignment(variant, groups)?.label).toBe('Otthon · Gázóra');
  });

  it('first screen is Rezsi tételek and Közműórák, agent under Rendezés', () => {
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain("label: 'Rezsi tételek'");
    expect(home).toContain("label: 'Közműórák'");
    expect(home).toContain("label: 'Rendezés és részletek'");
    expect(home).toContain('Új rezsitétel');
    expect(home).toContain('Dokumentumot nem kötelező feltölteni');
    expect(home).toContain('<MetersPage embedded />');
    expect(home).not.toContain('scopeBillIds={selectedGroup');
  });
});
