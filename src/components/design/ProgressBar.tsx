'use client';

import classNames from 'classnames';

type ProgressBarTone = 'primary' | 'success' | 'danger' | 'thresholds' | 'gradient';

interface ProgressBarProps {
  value: number;
  max: number;
  size?: 'sm' | 'md';
  tone?: ProgressBarTone;
  barClassName?: string;
  barStyle?: React.CSSProperties;
  className?: string;
}

// Consumption/limit scale used app-wide: green -> blue -> orange -> red
// as the bar fills toward (or past) its limit.
function resolveThresholdTone(progress: number): string {
  if (progress >= 90) return 'bg-[#DE3B4B]';
  if (progress >= 75) return 'bg-[#E8890C]';
  if (progress >= 50) return 'bg-[#2E7CD6]';
  return 'bg-[#1E9E6A]';
}

function resolveToneClass(tone: ProgressBarTone, progress: number): string {
  switch (tone) {
    case 'success':
      return 'bg-[#1E9E6A]';
    case 'danger':
      return 'bg-[#DE3B4B]';
    case 'gradient':
      return 'bg-[#6D5DF6]';
    case 'thresholds':
      return resolveThresholdTone(progress);
    default:
      return 'bg-primary';
  }
}

export function ProgressBar({ value, max, size = 'sm', tone = 'primary', barClassName, barStyle, className }: ProgressBarProps) {
  const progress = max > 0 ? Math.min(100, (value / max) * 100) : 0;

  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
      className={classNames(
        'block w-full bg-[#ECEAF7] rounded-full overflow-hidden',
        size === 'sm' ? 'h-[7px]' : 'h-[10px]',
        className,
      )}
    >
      <span
        className={classNames(
          'block h-full rounded-full transition-all duration-500',
          barClassName ?? resolveToneClass(tone, progress),
        )}
        style={{ width: `${progress}%`, ...barStyle }}
      />
    </span>
  );
}
