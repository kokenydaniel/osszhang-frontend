'use client';

import { NativeSelect } from '@/components/ui/native-select';
import type { OrderStatusTone } from '@/settings/business';
import { ORDER_STATUS_TONE_LABELS, ORDER_STATUS_TONES } from '@/settings/business';
import { orderStatusToneStyles } from './OptionsSelect';

export function OrderStatusToneSelect({
  value,
  onChange,
  className,
  disabled = false,
  size,
  wrapperClassName,
}: {
  value: OrderStatusTone;
  onChange: (tone: OrderStatusTone) => void;
  className?: string;
  disabled?: boolean;
  size?: 'sm' | 'default';
  wrapperClassName?: string;
}) {
  return (
    <NativeSelect
      size={size}
      wrapperClassName={wrapperClassName}
      surfaceClassName={orderStatusToneStyles[value]}
      className={className ? `font-medium ${className}` : 'font-medium'}
      value={value}
      onChange={(e) => onChange(e.target.value as OrderStatusTone)}
      disabled={disabled}
    >
      {ORDER_STATUS_TONES.map((tone) => (
        <option key={tone} value={tone}>
          {ORDER_STATUS_TONE_LABELS[tone]}
        </option>
      ))}
    </NativeSelect>
  );
}
