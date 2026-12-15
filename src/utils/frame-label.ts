/**
 * One wording for frame (keret) remainder everywhere: a negative
 * remainder is never "keretből marad −X Ft", it is an overspend:
 * "Túlléptük X Ft-tal".
 */
export function frameRemainingText(
  remaining: number,
  format: (amount: number) => string,
): string {
  return remaining < 0
    ? `Túlléptük ${format(Math.abs(remaining))}-tal`
    : `keretből marad ${format(remaining)}`;
}

/** Label/value pair form for stat cards that split label and amount. */
export function frameRemainingStat(
  remaining: number,
  format: (amount: number) => string,
): { label: string; value: string } {
  return remaining < 0
    ? { label: 'Túlléptük', value: `${format(Math.abs(remaining))}-tal` }
    : { label: 'Keretből marad', value: format(remaining) };
}
