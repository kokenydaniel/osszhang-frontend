'use client';

import classNames from 'classnames';

export type ProgressBarTone = 'primary' | 'success' | 'danger' | 'thresholds' | 'gradient' | 'frame' | 'completion' | 'goal';

interface ProgressBarProps {
  value: number;
  max: number;
  size?: 'sm' | 'md';
  tone?: ProgressBarTone;
  barClassName?: string;
  barStyle?: React.CSSProperties;
  className?: string;
  ariaLabel?: string;
}

/**
 * Semantic progress colours (approved budget preview, applied app-wide):
 * - frame: spending against a limit. Blue inside, orange near it
 *   (>=80%), red ONLY when actually over (>100%).
 * - completion: paying things off. Blue in progress, green at 100% —
 *   fully paid is good, never red.
 * - goal: saving toward a target. Blue in progress, green when reached.
 * - thresholds: legacy alias kept for limit-style bars; same meaning
 *   as frame so a full bar is never automatically red.
 */
export function resolveProgressToneClass(tone: ProgressBarTone, value: number, max: number): string {
  const ratio = max > 0 ? value / max : 0;
  switch (tone) {
    case 'success':
      return 'bg-[#1E9E6A]';
    case 'danger':
      return 'bg-[#DE3B4B]';
    case 'frame':
    case 'thresholds':
      if (ratio > 1) return 'bg-[#DE3B4B]';
      if (ratio >= 0.8) return 'bg-[#E8890C]';
      return 'bg-[#1673C4]';
    case 'completion':
    case 'goal':
      return ratio >= 1 ? 'bg-[#1E9E6A]' : 'bg-[#1673C4]';
    case 'gradient':
    default:
      return 'bg-[#1673C4]';
  }
}

export function ProgressBar({ value, max, size = 'sm', tone = 'primary', barClassName, barStyle, className, ariaLabel }: ProgressBarProps) {
  const progress = max > 0 ? Math.min(100, (value / max) * 100) : 0;

  return (
    <span
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
      aria-label={ariaLabel}
      className={classNames(
        'block w-full bg-[#E8EEF6] rounded-full overflow-hidden',
        size === 'sm' ? 'h-[7px]' : 'h-[10px]',
        className,
      )}
    >
      <span
        className={classNames(
          'block h-full rounded-full transition-all duration-500',
          barClassName ?? resolveProgressToneClass(tone, value, max),
        )}
        style={{ width: `${progress}%`, ...barStyle }}
      />
    </span>
  );
}
