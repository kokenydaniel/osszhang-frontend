import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupUtilityServices } from '@/calculations/utility-services';
import type { Meter } from '@/types/meters';
import type { UtilityBill } from '@/types/utilities';

const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, '..', relative), 'utf8');

const homePage = read('src/components/utilities/unified/utilities-home-page.tsx');
const instrument = read('src/components/utilities/unified/service-instrument.tsx');
const agentPanel = read('src/components/utilities/unified/agent-panel.tsx');
const metersPage = read('src/components/meters/meters-page.tsx');
const button = read('src/components/ui/button.tsx');
const documentModal = read('src/components/utilities/unified/document-extract-modal.tsx');

describe('deep-blue instrument button contrast', () => {
  it('defines inverse variants with dark text on white', () => {
    expect(button).toContain('inverse:');
    expect(button).toContain('bg-white text-[#0B3D6E]');
    expect(button).toContain('"inverse-outline":');
  });

  it('uses the inverse variants instead of conflicting className overrides', () => {
    expect(instrument).toContain('variant="inverse"');
    expect(instrument).toContain('variant="inverse-outline"');
    expect(instrument).not.toContain('Hozzárendelésre vár');
    // classNames does not merge conflicting utilities: a bg-white/text override
    // on the default variant rendered white-on-white.
    expect(instrument).not.toContain('className="mt-3 min-h-11 bg-white');
    expect(instrument).not.toContain('className="min-h-11 bg-white font-bold');
    expect(instrument).not.toContain('bg-white/10 font-bold text-white');
  });
});

describe('service selector without data (solar)', () => {
  it('does not fall back to the first group for an explicit valid type', () => {
    expect(homePage).toContain('validTypeParam');
    expect(homePage).toContain(
      'detailGroups.find((group) => group.serviceType === validTypeParam) ?? null',
    );
    expect(homePage).not.toContain('?? groups[0]\n    ?? null');
  });

  it('shows the agent panel and solar explanation in the empty state', () => {
    expect(homePage).toContain("selectedType === 'solar'");
    expect(homePage).toContain('vételezés, a betáplálás, a termelés és az önfogyasztás');
    expect(homePage).toContain('szaldó vagy bruttó');
    // Empty state still renders the agent area.
    const emptyState = homePage.slice(homePage.indexOf('még nincs adat'));
    expect(emptyState).toContain('<AgentPanel');
  });

  it('creates no solar group without service, meter or bill', () => {
    const gasMeter = {
      id: 1, name: 'Gázóra', icon: 'flame', unit: 'm³', location: 'Otthon', readings: [],
    } as Meter;
    const gasBill = {
      id: 1, type: 'Gáz', total: 20_000, dueDate: '2026-12-28', paidDate: null,
      paidBy: null, paidByUserId: null, splitRule: 'shared', partnerSharePercent: 50,
    } as UtilityBill;
    const groups = groupUtilityServices([], [gasMeter], [gasBill]);
    expect(groups.some((group) => group.serviceType === 'solar')).toBe(false);
    expect(groups.some((group) => group.serviceType === 'gas')).toBe(true);
  });
});

describe('agent panel duplication and filtering', () => {
  it('filters tariffs by selected type and deduplicates identical blocks', () => {
    expect(agentPanel).toContain('tariff.serviceType === serviceType');
    expect(agentPanel).not.toContain('!agentService?.serviceType');
    expect(agentPanel).toContain('findIndex');
  });

  it('filters tasks to the selected service when its id is known', () => {
    expect(agentPanel).toContain('task.serviceId === serviceId');
  });

  it('says honestly when a service has no forecast, weather or tariff yet', () => {
    expect(agentPanel).toContain('még nincs előrejelzés, időjárási értékelés vagy tarifa');
  });
});

describe('meters view inside the unified page', () => {
  it('shows every meter on the Közműórák tab, none hidden behind assignment', () => {
    expect(homePage).toContain('<MetersPage embedded />');
    expect(homePage).not.toContain('filterMeterIds=');
  });

  it('renders no second H1 when embedded and counts real locations', () => {
    expect(metersPage).toContain('<h2');
    expect(metersPage).toContain('distinctLocations');
    expect(metersPage).not.toContain('Object.keys(data.locationGroups).length');
    expect(metersPage).toContain('Összes óra mutatása');
    expect(metersPage).toContain('Ehhez a szolgáltatáshoz nincs óra');
  });
});

describe('annual chart empty state and layout', () => {
  it('shows an honest no-data message instead of a flat zero axis', () => {
    expect(instrument).toContain('hasData');
    expect(instrument).toContain('Még nincs');
    expect(instrument).toContain('nem mutatunk kitalált értékeket');
  });

  it('starts meterless services on the cost mode', () => {
    expect(instrument).toContain('hasConsumption ?');
    expect(instrument).toContain('Számla alapján');
  });

  it('renders the chart full width below the two-column grid', () => {
    expect(homePage).toContain('<ServiceAnnualChart');
    expect(homePage).toContain('xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]');
    expect(homePage).toContain('xl:sticky xl:top-4');
  });
});

describe('Hungarian date fields', () => {
  it('uses the Hungarian DatePicker in the document and payment modals', () => {
    expect(documentModal).toContain('<DatePicker');
    expect(homePage).toContain('<DatePicker value={payDate}');
    expect(homePage).not.toContain('type="date"');
    expect(documentModal).not.toContain("type={inputType}\n        inputMode={inputType === 'number' ? 'decimal' : undefined}\n        aria-label={FIELD_LABELS[key] ?? key}\n        className={`min-h-11 ${uncertain(key) ? 'border-[#E8890C] bg-[#FCF0DC]' : ''}`}\n        {...form.register(key)}\n      />\n      {extraction");
  });

  it('leaves no native date input anywhere in the app', () => {
    const savingsCard = read('src/components/savings/savings-investment-card.tsx');
    expect(savingsCard).not.toContain('type="date"');
    expect(savingsCard).toContain('<DatePicker');
  });
});

describe('no truncated important text', () => {
  it('wraps the sidebar tagline instead of ellipsising it', () => {
    const logo = read('src/components/layout/app-logo.tsx');
    expect(logo).not.toContain('truncate text-[11px]');
  });

  it('wraps settlement participant names', () => {
    const settlement = read('src/components/utilities/settlement/settlement-panel.tsx');
    expect(settlement).not.toContain('block truncate text-sm font-bold');
    expect(settlement).toContain('break-words');
  });
});


describe('simplified utilities visual round 2', () => {
  it('tab icon sits in a fixed box beside the label, no overlap', () => {
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    expect(home).toContain('flex h-5 w-5 shrink-0 items-center justify-center');
    expect(home).toContain('lg:hidden">{shortLabel}');
  });

  it('collapsed meter card always offers direct reading entry', () => {
    const panel = read('src/components/meters/meter-panel.tsx');
    expect(panel).toContain('{!open && !isReader ? (');
    expect(panel).toContain('Állás felvitele');
    expect(panel).not.toContain('!open && !recordedThisMonth && !isReader');
  });

  it('modal footer sticks to the bottom of the scroll area', () => {
    const footer = read('src/components/design/ModalFormFooter.tsx');
    expect(footer).toContain('sticky bottom-0');
  });

  it('document modal is choice-first, fields only after extraction or manual choice', () => {
    const modal = read('src/components/utilities/unified/document-extract-modal.tsx');
    expect(modal).toContain('Inkább kézzel rögzítem ebben az ablakban');
    expect(modal).toContain('{showForm ? (');
    expect(modal).toContain('Melyik órához tartozik?');
    expect(modal).not.toContain('assignmentOptions');
    expect(modal).toContain('A havi AI-keretet nem tudtam betölteni');
    expect(modal).toContain('Pl. Gáz, Víz, Villany');
    expect(modal).not.toContain('type: contractLabel ?? UTILITY_SERVICE_LABELS[serviceType]');
  });
});
