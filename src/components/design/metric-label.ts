import classNames from 'classnames';

export const metricLabelClass = 'text-xs font-bold uppercase tracking-[0.06em] leading-snug text-[#6E6A82]';

export function metricLabelClassName(...extra: classNames.Argument[]): string {
  return classNames(metricLabelClass, ...extra);
}
