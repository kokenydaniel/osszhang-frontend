import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { legacyUtilitiesRedirect, UTILITIES_HOME_PATH, utilitiesPath } from '@/config/utility-routes';
import {
  agentTaskStatusAfter,
  buildAnnualUtilitySeries,
  groupUtilityServices,
  inferServiceType,
  isUncertainDocumentField,
  quotaTone,
  splitReadingDigits,
} from '@/calculations/utility-services';
import { utilitiesCalculations } from '@/calculations/utilities';
import { UtilitiesClient } from '@/lib/api-client/clients/utilities-client';
import type { ApiClient } from '@/lib/api-client/api-client';
import type { Meter, MeterReading } from '@/types/meters';
import type { UtilityBill, UtilityService } from '@/types/utilities';
import { StatusCodes } from '@/types/api';

const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, '..', relative), 'utf8');

function bill(overrides: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Gáz',
    total: 20_000,
    dueDate: '2026-12-28',
    paidDate: null,
    paidBy: null,
    paidByUserId: null,
    splitRule: 'shared',
    partnerSharePercent: 50,
    ...overrides,
  };
}

function reading(id: number, date: string, value: number): MeterReading {
  const [year, month] = date.split('-').map(Number);
  return { id, date, month, year, value, is_reset: false, consumption: 0 };
}

function meter(overrides: Partial<Meter>): Meter {
  return {
    id: 1,
    name: 'Gázóra',
    icon: 'flame',
    unit: 'm³',
    location: 'Otthon',
    readings: [],
    ...overrides,
  };
}

const service: UtilityService = {
  id: 7,
  name: 'Gáz — Otthon',
  serviceType: 'gas',
  propertyLabel: 'Otthon',
  meterIds: [1],
  billIds: [1],
};

describe('unified route and legacy redirects', () => {
  it('sends old bills and meters links to the matching unified view, keeping selection', () => {
    expect(legacyUtilitiesRedirect('/utilities', {})).toBe(`${UTILITIES_HOME_PATH}?view=bills`);
    expect(legacyUtilitiesRedirect('/meters', { service: 'service:7' })).toBe(
      `${UTILITIES_HOME_PATH}?view=meters&service=service%3A7`,
    );
    expect(legacyUtilitiesRedirect('/meters', { type: 'solar', junk: 'x' })).toBe(
      `${UTILITIES_HOME_PATH}?view=meters&type=solar`,
    );
    expect(utilitiesPath()).toBe(`${UTILITIES_HOME_PATH}?view=bills`);
    // Every tab carries its view explicitly: overview omitted used to
    // fall back to bills, so Részletek never opened.
    expect(utilitiesPath('overview')).toBe(`${UTILITIES_HOME_PATH}?view=overview`);
    expect(utilitiesPath('meters')).toBe(`${UTILITIES_HOME_PATH}?view=meters`);
    expect(utilitiesPath('overview', { service: 'meter:2' })).toBe(
      `${UTILITIES_HOME_PATH}?view=overview&service=meter%3A2`,
    );
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain("params.set('view', nextView);");
    expect(home).not.toContain("if (nextView !== 'overview')");
  });

  it('has one menu entry and no separate Rezsi / Közműórák entries', () => {
    const sidebar = read('src/components/layout/Sidebar.tsx');
    const bottomNav = read('src/components/layout/mobile-bottom-nav.tsx');
    for (const source of [sidebar, bottomNav]) {
      expect(source).toContain('Rezsi és közművek');
      expect(source).toContain(UTILITIES_HOME_PATH);
      expect(source).not.toContain("href: '/utilities'");
      expect(source).not.toContain("href: '/meters'");
      expect(source).not.toContain("label: 'Közműórák'");
    }
  });
});

describe('service grouping', () => {
  it('puts linked records under their service and legacy records in normal separate groups', () => {
    const groups = groupUtilityServices(
      [service],
      [meter({ id: 1 }), meter({ id: 2, name: 'Vízmérő', icon: 'droplets', unit: 'm³' })],
      [bill({ id: 1, serviceId: 7 }), bill({ id: 2, type: 'Biztosítás' })],
    );
    const gas = groups.find((group) => group.key === 'service:7');
    expect(gas?.meters.map((item) => item.id)).toEqual([1]);
    expect(gas?.bills.map((item) => item.id)).toEqual([1]);
    const water = groups.find((group) => group.key === 'meter:2');
    expect(water?.meters.map((item) => item.id)).toEqual([2]);
    const other = groups.find((group) => group.contractLabel === 'Biztosítás');
    expect(other?.bills.map((item) => item.id)).toEqual([2]);
    // Every record appears exactly once.
    expect(groups.flatMap((group) => group.meters)).toHaveLength(2);
    expect(groups.flatMap((group) => group.bills)).toHaveLength(2);
  });

  it('infers types generically and supports several properties of one type', () => {
    expect(inferServiceType('Napelem ad-vesz')).toBe('solar');
    expect(inferServiceType('Villany')).toBe('electricity');
    expect(inferServiceType('Közös költség')).toBe('other');
    const second: UtilityService = { ...service, id: 8, name: 'Gáz — Nyaraló', meterIds: [], billIds: [] };
    const groups = groupUtilityServices([service, second], [], []);
    expect(groups.filter((group) => group.serviceType === 'gas')).toHaveLength(2);
  });
});

describe('modern instrument helpers', () => {
  it('separates decimals for the digit display', () => {
    expect(splitReadingDigits(1284.6)).toEqual({ integer: '1284', decimals: '6' });
    expect(splitReadingDigits(null)).toEqual({ integer: '—', decimals: '' });
  });

  it('quota tone warns near the limit and is red only over it', () => {
    expect(quotaTone(50, 100)).toBe('ok');
    expect(quotaTone(85, 100)).toBe('near');
    expect(quotaTone(101, 100)).toBe('over');
  });

  it('annual series has 12 calendar months, marks partial, and sums bill cost', () => {
    const gasMeter = meter({
      readings: [reading(1, '2026-01-01', 0), reading(2, '2026-02-01', 100), reading(3, '2026-02-15', 140)],
    });
    const annual = buildAnnualUtilitySeries(
      [gasMeter],
      [bill({ id: 3, total: 30_000, dueDate: '2026-02-20', periodStart: '2026-01-15', periodEnd: '2026-02-14' })],
      2026,
    );
    expect(annual).toHaveLength(12);
    expect(annual[0].consumption).toBeCloseTo(100);
    expect(annual[0].partial).toBe(false);
    expect(annual[1].consumption).toBeCloseTo(40);
    expect(annual[1].partial).toBe(true);
    expect(annual[1].cost).toBe(30_000);
    expect(annual[2].consumption).toBeNull();
    expect(annual[2].cost).toBeNull();
  });
});

describe('document extraction review', () => {
  it('flags uncertain and low-confidence fields for the user to check', () => {
    expect(isUncertainDocumentField('total', { total: 0.97 }, [])).toBe(false);
    expect(isUncertainDocumentField('total', { total: 0.5 }, [])).toBe(true);
    expect(isUncertainDocumentField('dueDate', { dueDate: 0.99 }, ['dueDate'])).toBe(true);
  });

  it('saves only on approval, with attach, and never makes monthly photos mandatory', () => {
    const modal = read('src/components/utilities/unified/document-extract-modal.tsx');
    expect(modal).toContain('Számla csatolása');
    expect(modal).toContain('Új tétel és csatolás');
    expect(modal).toContain('attachDocument');
    expect(modal).toContain('Opcionális segítség');
    expect(modal).toContain('kézzel is rögzítheted');
    expect(modal).toContain('Bizonytalan — ellenőrizd');
    expect(modal).toContain('Számla csatolása:');

    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain('Számla feltöltése');
    expect(home).toContain('billAgentSignals');
    expect(home).toContain('agentDocumentSummary');
    expect(home).not.toContain('hozzárendelésre vár');
    const table = read('src/components/utilities/bills-table/bills-table.tsx');
    expect(table).toContain('Számla csatolása');
    expect(table).toContain('AI részletek');
    const panel = read('src/components/utilities/unified/agent-panel.tsx');
    expect(panel).toContain('AI ügynök: nincs döntésre váró teendő');
  });
});

describe('agent tasks', () => {
  it('maps decisions to statuses, including undo back to pending', () => {
    expect(agentTaskStatusAfter('approve')).toBe('approved');
    expect(agentTaskStatusAfter('dismiss')).toBe('dismissed');
    expect(agentTaskStatusAfter('snooze')).toBe('snoozed');
    expect(agentTaskStatusAfter('undo')).toBe('pending');
  });

  it('renders decision cards, not a chat, with source and undo', () => {
    const panel = read('src/components/utilities/unified/agent-panel.tsx');
    expect(panel).toContain('Jóváhagyom');
    expect(panel).toContain('Nem most');
    expect(panel).toContain('Elutasítom');
    expect(panel).toContain('Visszavonás');
    expect(panel).toContain('Forrás:');
    expect(panel).toContain('Még tanul');
  });
});

describe('bill payment keeps one record', () => {
  it('payment payload updates the same bill fields the budget reads', () => {
    const payload = utilitiesCalculations.buildPaymentPayload(2, '2026-12-20', 3);
    expect(payload).toEqual({ paidDate: '2026-12-20', paidByUserId: 2, paidBy: 'household' });
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain('utilitiesClient.update(payingBill.id, payload)');
    expect(home).toContain('Mikor fizetted be?');
  });

  it('an unrelated bill edit preserves the service link and document fields', () => {
    const existing = bill({
      serviceId: 7,
      meterId: 1,
      periodStart: '2026-11-18',
      periodEnd: '2026-12-17',
      consumptionQuantity: 196.6,
      tariffName: 'Általános tarifa',
      documentExtractionId: 42,
    });
    const payload = utilitiesCalculations.buildBillFormPayload(
      { type: 'Gáz', total: '21000', dueDate: '2026-12-28', splitRule: 'shared' },
      true,
      existing,
    );
    expect(payload.serviceId).toBe(7);
    expect(payload.meterId).toBe(1);
    expect(payload.consumptionQuantity).toBe(196.6);
    expect(payload.documentExtractionId).toBe(42);
  });
});

describe('partial and reader views', () => {
  it('partial sees only the bills view; reader gets no edit actions', () => {
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain("const view: UtilitiesView = isPartial");
    expect(home).toContain('A saját részed a közös számlákból');
    expect(home).toContain('Csak nézés: módosításhoz szerkesztési jog kell.');
    const instrument = read('src/components/utilities/unified/service-instrument.tsx');
    expect(instrument).not.toContain('Hozzárendelésre vár');
    expect(instrument).toContain('Számla csatolása ehhez a tételhez');
    expect(instrument).toContain('Kifizettem');
    expect(instrument).toContain('Részleges hónap');
  });
});

describe('new API client contract (mocked)', () => {
  function mockClient(handlers: Record<string, unknown>) {
    const api = {
      getJson: vi.fn(async (endpoint: string) => handlers[`GET ${endpoint}`]),
      postJson: vi.fn(async (endpoint: string) => handlers[`POST ${endpoint}`]),
      putJson: vi.fn(async (endpoint: string) => handlers[`PUT ${endpoint}`]),
      deleteJson: vi.fn(async (endpoint: string) => handlers[`DELETE ${endpoint}`]),
      postFormData: vi.fn(async (endpoint: string) => handlers[`FORM ${endpoint}`]),
      response: (status: string, body: unknown) => [status, body],
    };
    return { client: new UtilitiesClient(api as unknown as ApiClient), api };
  }

  it('loads services, usage, agent overview and acts on tasks', async () => {
    const { client, api } = mockClient({
      'GET utilities/services': ['200', { services: [service] }],
      'GET utilities/documents/usage': ['200', { used: 2, limit: 20, remaining: 18, model: 'test', configured: true }],
      'GET utilities/agent/overview': ['200', { generatedAt: '2026-12-19', services: [], tariffs: [], tasks: [], usage: { used: 2, limit: 20, remaining: 18, configured: true } }],
      'POST utilities/agent/tasks/5/approve': ['200', { id: 5, type: 'quota', title: 'Keret', status: 'approved' }],
      'POST utilities/agent/tasks/5/undo': ['200', { id: 5, type: 'quota', title: 'Keret', status: 'pending' }],
      'FORM utilities/documents/extract': ['200', { extractionId: 9, fields: { total: 1000 }, confidence: { total: 0.9 }, uncertainFields: [], usage: { used: 3, limit: 20, remaining: 17, configured: true } }],
      'POST utilities/documents/9/attach': ['200', { attached: true }],
    });
    const services = await client.getServices();
    expect(services?.[0]).toBe(StatusCodes.Http200);
    if (services?.[0] === StatusCodes.Http200) expect(services[1].services[0].id).toBe(7);
    const usage = await client.getDocumentUsage();
    if (usage?.[0] === StatusCodes.Http200) expect(usage[1].remaining).toBe(18);
    const overview = await client.getAgentOverview('2026-12');
    if (overview?.[0] === StatusCodes.Http200) expect(overview[1].tasks).toEqual([]);
    expect(api.getJson).toHaveBeenCalledWith('utilities/agent/overview', { params: { month: '2026-12' } });
    const approved = await client.actOnAgentTask(5, 'approve');
    if (approved?.[0] === StatusCodes.Http200) expect(approved[1].status).toBe('approved');
    const undone = await client.actOnAgentTask(5, 'undo');
    if (undone?.[0] === StatusCodes.Http200) expect(undone[1].status).toBe('pending');
    const extraction = await client.extractDocument(new File(['x'], 'szamla.pdf', { type: 'application/pdf' }));
    if (extraction?.[0] === StatusCodes.Http200) expect(extraction[1].extractionId).toBe(9);
    const attached = await client.attachDocument(9, 1, { meterId: null });
    if (attached?.[0] === StatusCodes.Http200) expect(attached[1].attached).toBe(true);
    // The user's meter choice is always explicit: null means no meter.
    expect(api.postJson).toHaveBeenCalledWith(
      'utilities/documents/9/attach',
      expect.objectContaining({ utilityId: 1, meterId: null }),
    );
  });

  it('creates, updates and deletes a service', async () => {
    const { client } = mockClient({
      'POST utilities/services': ['201', service],
      'PUT utilities/services/7': ['200', { ...service, name: 'Gáz — Otthon 2' }],
      'DELETE utilities/services/7': ['204', null],
    });
    const created = await client.createService({ name: 'Gáz', serviceType: 'gas' });
    if (created?.[0] === StatusCodes.Http201) expect(created[1].id).toBe(7);
    const updated = await client.updateService(7, { name: 'Gáz — Otthon 2' });
    if (updated?.[0] === StatusCodes.Http200) expect(updated[1].name).toContain('2');
    expect((await client.deleteService(7))?.[0]).toBe('204');
  });
});
