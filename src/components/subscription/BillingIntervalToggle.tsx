'use client';

import classNames from 'classnames';
import { yearlyFreeMonths } from '@/config/billing/subscription-plans';
import type { BillingInterval } from '@/config/billing/subscription-plans';

interface BillingIntervalToggleProps {
  value: BillingInterval;
  onChange: (interval: BillingInterval) => void;
  className?: string;
}

export function BillingIntervalToggle({ value, onChange, className }: BillingIntervalToggleProps) {
  const freeMonths = Math.max(yearlyFreeMonths('pro'), yearlyFreeMonths('premium'));

  return (
    <div
      className={classNames(
        'inline-flex max-w-full shrink-0 items-center overflow-x-auto overscroll-x-contain rounded-full border border-[#E6E3F2] bg-[#FAF9FF] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
      role="group"
      aria-label="Számlázási időszak"
    >
      <button
        type="button"
        onClick={() => onChange('monthly')}
        className={classNames(
          'inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition-colors',
          value === 'monthly'
            ? 'bg-[#6D5DF6] text-white'
            : 'text-[#6E6A82] hover:bg-[#EFEDFD] hover:text-[#211D33]',
        )}
      >
        Havi
      </button>
      <button
        type="button"
        onClick={() => onChange('yearly')}
        className={classNames(
          'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-bold transition-colors',
          value === 'yearly'
            ? 'bg-[#6D5DF6] text-white'
            : 'text-[#6E6A82] hover:bg-[#EFEDFD] hover:text-[#211D33]',
        )}
      >
        Éves
        {freeMonths > 0 && (
          <span className="rounded-full bg-[#E7F6EE] px-1.5 py-0.5 text-[0.65rem] font-bold leading-none text-[#177A4C]">
            {freeMonths} hó ingyen
          </span>
        )}
      </button>
    </div>
  );
}
