import { describe, expect, it } from 'vitest';
import { Trash2 } from 'lucide-react';
import { utilityVisual } from '@/components/utilities/utility-visual';
import { budgetCategoryIcon } from '@/components/budget/category-icon';

const TRASH_NAMES = [
  'Kuka',
  'Kommunális hulladék',
  'Szelektív hulladék',
  'Szemétszállítás',
  'Hulladékszállítás',
  'Hulladékgazdálkodás',
  'MOHU',
  'Köztisztaság',
  'kommunalis',
  'szelektiv',
];

describe('trash icon name matching', () => {
  it.each(TRASH_NAMES)('utility "%s" gets the trash icon', (name) => {
    expect(utilityVisual(name).icon).toBe(Trash2);
  });

  it.each(TRASH_NAMES)('budget category "%s" gets the trash icon', (name) => {
    expect(budgetCategoryIcon(name)).toBe(Trash2);
  });
});
