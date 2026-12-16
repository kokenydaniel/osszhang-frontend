'use client';

import { NativeSelect } from '@/components/ui/native-select';
import type { OrderStatusTone } from '@/settings/business';

const toneStyles: Record<OrderStatusTone, string> = {
  success: 'border-[#D9E2EF] bg-[#E7F6EE] text-[#177A4C]',
  danger: 'border-[#D9E2EF] bg-[#FDEBEC] text-[#B42332]',
  warning: 'border-[#F2DCAE] bg-[#FDF0DC] text-[#9A5F04]',
  info: 'border-[#D9E2EF] bg-[#E8F1FC] text-[#1F5FA8]',
  primary: 'border-[#D9E2EF] bg-[#E3EEF9] text-[#125E9F]',
  neutral: 'border-[#D9E2EF] bg-white text-[#13233B]',
};

export const orderStatusToneStyles = toneStyles;

export function OptionsSelect({
  value,
  onChange,
  options,
  className,
  placeholder = 'Válassz…',
  disabled = false,
  tone,
  size,
  wrapperClassName,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  tone?: OrderStatusTone;
  size?: 'sm' | 'default';
  wrapperClassName?: string;
}) {
  const list = options.length > 0 ? options : [value].filter(Boolean);

  return (
    <NativeSelect
      size={size}
      wrapperClassName={wrapperClassName}
      surfaceClassName={tone ? toneStyles[tone] : toneStyles.neutral}
      className={className ? `font-medium ${className}` : 'font-medium'}
      value={list.includes(value) ? value : list[0] ?? ''}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    >
      {list.length === 0 && <option value="">{placeholder}</option>}
      {list.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
      {value && !list.includes(value) && <option value={value}>{value} (régi)</option>}
    </NativeSelect>
  );
}
