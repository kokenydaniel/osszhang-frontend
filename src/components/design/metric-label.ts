import classNames from 'classnames';

// 11px on mobile so long Hungarian labels fit a 360px 2-column KPI card
// without hyphenation; words wrap whole (hyphens-none), never mid-word.
export const metricLabelClass =
  'text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] leading-snug text-[#6E6A82] break-normal hyphens-none [overflow-wrap:normal]';

export function metricLabelClassName(...extra: classNames.Argument[]): string {
  return classNames(metricLabelClass, ...extra);
}
