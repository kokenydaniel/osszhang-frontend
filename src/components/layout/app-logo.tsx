import { Command } from 'lucide-react';
import { APP_NAME } from '@/config/branding';
import classNames from 'classnames';

const sizes = {
  sm: { box: 'h-8 w-8 rounded-[9px]', icon: 16, text: 'text-sm' },
  md: { box: 'h-[34px] w-[34px] rounded-[11px]', icon: 18, text: 'text-base' },
  lg: { box: 'h-11 w-11 rounded-[11px]', icon: 20, text: 'text-lg' },
} as const;

interface AppLogoProps {
  size?: keyof typeof sizes;
  showName?: boolean;
  className?: string;
  nameClassName?: string;
}

export function AppLogo({
  size = 'md',
  showName = true,
  className,
  nameClassName,
}: AppLogoProps) {
  const s = sizes[size];

  return (
    <div className={classNames('flex items-center gap-2.5', className)}>
      <div
        className={classNames(
          'flex shrink-0 items-center justify-center bg-primary',
          s.box,
        )}
      >
        <Command size={s.icon} className="text-primary-foreground" strokeWidth={2.5} />
      </div>
      {showName ? (
        <span className={classNames('font-extrabold leading-none tracking-tight text-[#211D33]', s.text, nameClassName)}>
          {APP_NAME}
        </span>
      ) : null}
    </div>
  );
}
