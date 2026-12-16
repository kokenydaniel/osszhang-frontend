'use client';

import classNames from 'classnames';

interface MiniSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  title?: string;
  tone?: 'primary' | 'success';
  disabled?: boolean;
}

export function MiniSwitch({ checked, onChange, label, title, tone = 'primary', disabled }: MiniSwitchProps) {
  const activeClass = tone === 'success' ? 'bg-[#177A4C]' : 'bg-[#1673C4]';

  return (
    <label className="inline-flex min-h-11 items-center gap-2 cursor-pointer select-none" title={title}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={classNames(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors',
          checked ? activeClass : 'bg-[#B9D2EC]',
          disabled && 'opacity-50 cursor-not-allowed',
        )}
      >
        <span
          className={classNames(
            'absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform',
            checked && 'translate-x-5',
          )}
        />
      </button>
      <span className="text-[13px] font-bold leading-snug text-[#13233B]">{label}</span>
    </label>
  );
}
