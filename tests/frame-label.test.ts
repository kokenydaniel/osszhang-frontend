import { describe, expect, it } from 'vitest';
import { frameRemainingStat, frameRemainingText } from '@/utils/frame-label';

const fmt = (n: number) => `${n} Ft`;

describe('frameRemainingText', () => {
  it('shows the remainder while inside the frame', () => {
    expect(frameRemainingText(5000, fmt)).toBe('keretből marad 5000 Ft');
    expect(frameRemainingText(0, fmt)).toBe('keretből marad 0 Ft');
  });

  it('never shows a negative remainder, it names the overspend', () => {
    expect(frameRemainingText(-12400, fmt)).toBe('Túlléptük 12400 Ft-tal');
  });

  it('splits label and value the same way for stat cards', () => {
    expect(frameRemainingStat(5000, fmt)).toEqual({
      label: 'Keretből marad',
      value: '5000 Ft',
    });
    expect(frameRemainingStat(-12400, fmt)).toEqual({
      label: 'Túlléptük',
      value: '12400 Ft-tal',
    });
  });
});
