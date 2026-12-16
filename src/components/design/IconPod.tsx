import classNames from 'classnames';
import type { LucideIcon } from 'lucide-react';

const tones = {
  primary: 'bg-[#E3EEF9] text-[#125E9F]',
  neutral: 'bg-[#E3EEF9] text-[#125E9F]',
  success: 'bg-[#E7F6EE] text-[#177A4C]',
  warning: 'bg-[#FDF0DC] text-[#9A5F04]',
  danger: 'bg-[#FDEBEC] text-[#B42332]',
  info: 'bg-[#E8F1FC] text-[#1F5FA8]',
} as const;

export type IconPodTone = keyof typeof tones | 'teal' | 'coral' | 'mint' | 'sky' | 'amber' | 'violet' | 'slate';

const legacyMap: Record<string, IconPodTone> = {
  teal: 'primary',
  coral: 'danger',
  mint: 'success',
  sky: 'info',
  amber: 'warning',
  violet: 'primary',
  slate: 'neutral',
};

interface IconPodProps {
  icon: LucideIcon;
  tone?: IconPodTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  solid?: boolean;
}

const solidTones = {
  primary: 'bg-primary text-primary-foreground',
  neutral: 'bg-foreground text-background',
  success: 'bg-emerald-500 text-white',
  warning: 'bg-amber-500 text-white',
  danger: 'bg-rose-500 text-white',
  info: 'bg-sky-500 text-white',
} as const;

export function IconPod({ icon: Icon, tone = 'primary', size = 'md', className, solid = false }: IconPodProps) {
  const resolved = (tone in tones ? tone : legacyMap[tone] ?? 'primary') as keyof typeof tones;
  const sizeClass = {
    sm: 'h-[34px] w-[34px] rounded-[11px] [&_svg]:size-[18px]',
    md: 'h-[34px] w-[34px] rounded-[11px] [&_svg]:size-[18px]',
    lg: 'h-11 w-11 rounded-[11px] [&_svg]:size-5',
  }[size];

  return (
    <div
      className={classNames(
        'flex items-center justify-center shrink-0',
        sizeClass,
        solid ? solidTones[resolved] : tones[resolved],
        className,
      )}
    >
      <Icon strokeWidth={2} />
    </div>
  );
}
