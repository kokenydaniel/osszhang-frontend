import { describe, expect, it } from 'vitest';
import {
  initialUtilityDocumentTarget,
  utilityDocumentMatchHeading,
  utilityDocumentSplitLabel,
} from '@/calculations/utility-document-link';
import type {
  UtilityDocumentExtraction,
  UtilityDocumentMatch,
} from '@/types/utilities';

const match = (overrides: Partial<UtilityDocumentMatch> = {}): UtilityDocumentMatch => ({
  utilityId: 7,
  type: 'Gáz',
  total: 21493,
  dueDate: '2026-12-28',
  paidDate: null,
  splitParticipants: [
    { userId: 1, percent: 50 },
    { userId: 2, percent: 50 },
  ],
  matchLevel: 'exact',
  reasons: ['amount', 'dueDate', 'service'],
  ...overrides,
});

const extraction = (
  overrides: Partial<UtilityDocumentExtraction> = {},
): UtilityDocumentExtraction => ({
  extractionId: 3,
  fields: {},
  confidence: {},
  uncertainFields: [],
  usage: { used: 1, limit: 30, remaining: 29, configured: true },
  matches: [match()],
  recommendedUtilityId: 7,
  requiresChoice: false,
  ...overrides,
});

describe('utility document existing-item linking', () => {
  it('defaults one exact match to the existing item', () => {
    const result = extraction();
    expect(initialUtilityDocumentTarget(result)).toBe('existing:7');
    expect(utilityDocumentMatchHeading(result, match()))
      .toBe('Meglévő tételhez kapcsoljuk: Gáz');
  });

  it('does not guess when several matches are possible', () => {
    const result = extraction({
      matches: [match(), match({ utilityId: 8 })],
      recommendedUtilityId: null,
      requiresChoice: true,
    });
    expect(initialUtilityDocumentTarget(result)).toBe('');
    expect(utilityDocumentMatchHeading(result, null)).toContain('Több lehetséges');
  });

  it('does not default to a new item when there is no match', () => {
    const result = extraction({
      matches: [],
      recommendedUtilityId: null,
      requiresChoice: true,
    });
    expect(initialUtilityDocumentTarget(result)).toBe('');
    expect(utilityDocumentMatchHeading(result, null)).toContain('Nem találtam');
  });

  it('shows the stored split with names and percentages', () => {
    expect(utilityDocumentSplitLabel(match(), [
      { id: 1, name: 'Első' },
      { id: 2, name: 'Második' },
    ])).toBe('Első 50% / Második 50%');
  });
});
