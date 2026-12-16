import { APP_NAME, APP_TAGLINE } from '@/config/branding';
import classNames from 'classnames';

const sizes = {
  sm: { box: 'h-8 w-8 rounded-[9px]', icon: 20, text: 'text-sm' },
  md: { box: 'h-[34px] w-[34px] rounded-[10px]', icon: 22, text: 'text-base' },
  lg: { box: 'h-11 w-11 rounded-[11px]', icon: 28, text: 'text-lg' },
} as const;

interface AppLogoProps {
  size?: keyof typeof sizes;
  showName?: boolean;
  showTagline?: boolean;
  className?: string;
  nameClassName?: string;
}

/** Roof mark: every household finance module under one roof. */
export function AppLogo({
  size = 'md',
  showName = true,
  showTagline = false,
  className,
  nameClassName,
}: AppLogoProps) {
  const s = sizes[size];

  return (
    <div className={classNames('flex min-w-0 items-center gap-2.5', className)}>
      <div
        className={classNames(
          'flex shrink-0 items-center justify-center bg-[#0B3D6E]',
          s.box,
        )}
        aria-hidden
      >
        <svg width={s.icon} height={s.icon} viewBox="0 0 40 40" fill="none">
          <path
            d="M8 21 L20 10 L32 21"
            stroke="#fff"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M13 27 h14" stroke="#7FB3E0" strokeWidth="3.4" strokeLinecap="round" />
        </svg>
      </div>
      {showName ? (
        <span className="min-w-0">
          <span className={classNames('block truncate font-extrabold leading-none tracking-tight text-[#13233B]', s.text, nameClassName)}>
            {APP_NAME}
          </span>
          {showTagline ? (
            <span className="mt-1 block truncate text-[11px] font-medium leading-none text-[#5A6B84]">
              {APP_TAGLINE}
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
