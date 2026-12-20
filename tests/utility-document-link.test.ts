import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canPartialAttachToBill,
  isMeterChoiceMade,
  isUtilityAssignmentTask,
  meterChoiceValue,
  utilityBillSplitLabel,
  utilityBillsForDocumentMonth,
  utilityDocumentDifferenceWarnings,
  utilityDocumentMonths,
  utilityDocumentSignal,
} from '@/calculations/utility-document-link';
import type { UtilityBill } from '@/types/utilities';

const read = (relative: string) =>
  readFileSync(path.resolve(__dirname, '..', relative), 'utf8');

const bill = (overrides: Partial<UtilityBill> = {}): UtilityBill => ({
  id: 1,
  type: 'Gáz',
  total: 21_493,
  dueDate: '2026-12-28',
  paidDate: null,
  paidBy: null,
  paidByUserId: null,
  splitRule: 'shared',
  partnerSharePercent: 50,
  splitParticipants: [
    { userId: 1, percent: 50 },
    { userId: 2, percent: 50 },
  ],
  ...overrides,
});

describe('user-chosen document attachment', () => {
  it('lists two same-name December bills as separate choices, in due-date order', () => {
    const bills = [
      bill({ id: 2, dueDate: '2026-12-28' }),
      bill({ id: 1, dueDate: '2026-11-30' }),
      bill({ id: 3, dueDate: '2026-12-02', paidDate: '2026-12-01' }),
      bill({ id: 4, type: 'Víz', dueDate: '2026-12-10' }),
    ];
    const december = utilityBillsForDocumentMonth(bills, '2026-12');
    expect(december.map((item) => item.id)).toEqual([3, 4, 2]);
    expect(december.filter((item) => item.type === 'Gáz')).toHaveLength(2);
    expect(utilityDocumentMonths(bills, '2026-12')).toEqual(['2026-12', '2026-11']);
  });

  it('meter choice is explicit: unchosen, no meter, or a chosen meter', () => {
    expect(isMeterChoiceMade('')).toBe(false);
    expect(isMeterChoiceMade('none')).toBe(true);
    expect(meterChoiceValue('none')).toBeNull();
    expect(meterChoiceValue('5')).toBe(5);
  });

  it('warns on amount, deadline and period differences without deciding', () => {
    const warnings = utilityDocumentDifferenceWarnings(
      bill({ periodStart: '2026-11-18', periodEnd: '2026-12-17' }),
      {
        total: 22_000,
        dueDate: '2026-12-30',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
      },
    );
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toContain('Összeg eltér');
    expect(warnings[1]).toContain('Határidő eltér');
    expect(warnings[2]).toContain('Időszak eltér');
    expect(utilityDocumentDifferenceWarnings(bill(), {
      total: 21_493,
      dueDate: '2026-12-28',
      periodStart: '2026-11-18',
      periodEnd: '2026-12-17',
    })).toEqual([]);
  });

  it('AI state comes from the attached document and chosen meter only', () => {
    const meter = { name: 'Gázóra', location: 'Otthon' };
    expect(utilityDocumentSignal(bill(), null).label).toBe('Nincs csatolt számla');
    expect(utilityDocumentSignal(bill(), meter).detail).toContain('Gázóra · Otthon');
    expect(utilityDocumentSignal(bill({ documentExtractionId: 9 }), null).label)
      .toBe('AI: számla csatolva, óra nélkül');
    const both = utilityDocumentSignal(bill({ documentExtractionId: 9, meterId: 5 }), meter);
    expect(both.label).toBe('AI: számla és óra csatolva');
    expect(both.kind).toBe('ai');
  });

  it('partial participant attaches only to own or shared bills', () => {
    const options = {
      defaultParticipants: [
        { userId: 1, percent: 50 },
        { userId: 3, percent: 50 },
      ],
      partnerId: 3,
    };
    // Shared with the partial participant (user 3).
    expect(canPartialAttachToBill(bill({ splitParticipants: null }), 3, options)).toBe(true);
    // Shared only between others.
    expect(canPartialAttachToBill(bill({
      splitParticipants: [{ userId: 1, percent: 50 }, { userId: 2, percent: 50 }],
    }), 3, options)).toBe(false);
    // Own private bill, and somebody else's private bill.
    expect(canPartialAttachToBill(bill({
      splitRule: 'partner-private', privateOwnerUserId: 3, splitParticipants: null,
    }), 3, options)).toBe(true);
    expect(canPartialAttachToBill(bill({
      splitRule: 'partner-private', privateOwnerUserId: 1, splitParticipants: null,
    }), 3, options)).toBe(false);
    expect(canPartialAttachToBill(bill(), null, options)).toBe(false);
  });

  it('shows the stored split with names and percentages', () => {
    expect(utilityBillSplitLabel(bill(), [
      { id: 1, name: 'Első' },
      { id: 2, name: 'Második' },
    ])).toBe('Első 50% / Második 50%');
  });

  it('hides only assignment-style agent tasks, keeps real decisions', () => {
    expect(isUtilityAssignmentTask({ type: 'assignment', title: 'Kösd össze' })).toBe(true);
    expect(isUtilityAssignmentTask({ type: 'quota', title: 'Hozzárendelésre vár: 25 csoport' })).toBe(true);
    expect(isUtilityAssignmentTask({ type: 'quota', title: 'Keret figyelmeztetés' })).toBe(false);
    expect(isUtilityAssignmentTask({ type: 'anomaly', title: 'Szokatlan fogyasztás' })).toBe(false);
  });

  it('modal order is bill, meter, upload, review — with no match list or defaults', () => {
    const modal = read('src/components/utilities/unified/document-extract-modal.tsx');
    const billStep = modal.indexOf('Melyik tételhez tartozik?');
    const meterStep = modal.indexOf('Melyik órához tartozik?');
    const uploadStep = modal.indexOf("'3. Számla feltöltése'");
    expect(billStep).toBeGreaterThan(-1);
    expect(meterStep).toBeGreaterThan(billStep);
    expect(uploadStep).toBeGreaterThan(meterStep);
    expect(modal).toContain("useState<UtilityMeterChoice>('')");
    expect(modal).toContain('Nincs óra');
    expect(modal).toContain('Határidő: {formatDate(bill.dueDate)}');
    expect(modal).toContain('billPaymentLabel(bill)');
    expect(modal).toContain('meterId: selectedMeterId');
    expect(modal).not.toContain('matches');
    expect(modal).not.toContain('assignmentOptions');
    expect(modal).not.toContain('Hozzárendelésre vár');
    expect(modal).not.toContain('Pontos egyezés');
  });

  it('main page has no pending assignment list, bulk approval or waiting labels', () => {
    const home = read('src/components/utilities/unified/utilities-home-page.tsx');
    const instrument = read('src/components/utilities/unified/service-instrument.tsx');
    const panel = read('src/components/utilities/unified/agent-panel.tsx');
    for (const source of [home, instrument, panel]) {
      expect(source).not.toContain('hozzárendelésre vár');
      expect(source).not.toContain('Hozzárendelésre vár');
      expect(source).not.toContain('összekapcsolásra vár');
    }
    expect(home).not.toContain('bulkSuggestions');
    expect(home).not.toContain('unlinkedGroups');
    expect(home).toContain('attachableBillIds');
    expect(home).toContain('documentSummary={agentDocumentSummary}');
    // Reader gets no upload/attach entry point; partial only own/shared.
    expect(home).toContain('canAttachDocument={canEdit || isPartial}');
    expect(home).toContain('canCreateNew={!isPartial && !documentBill}');
  });
});
