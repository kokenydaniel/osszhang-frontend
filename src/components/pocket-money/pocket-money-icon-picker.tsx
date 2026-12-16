'use client';

import classNames from 'classnames';
import { POCKET_MONEY_ICON_CATALOG } from '@/config/pocket-money-icons';
import { PocketMoneyAvatar } from './pocket-money-avatar';

type PocketMoneyIconPickerProps = {
  value: string;
  onChange: (iconId: string) => void;
  stickerColor?: string | null;
  iconColor?: string | null;
};

export function PocketMoneyIconPicker({
  value,
  onChange,
  stickerColor,
  iconColor,
}: PocketMoneyIconPickerProps) {
  return (
    <div
      className="grid grid-cols-4 gap-2 overflow-y-auto p-1 max-h-64 min-[420px]:grid-cols-5 sm:grid-cols-8"
      role="radiogroup"
      aria-label="Ikon választása"
    >
      {POCKET_MONEY_ICON_CATALOG.map((icon) => {
        const selected = value === icon.id;
        return (
          <button
            key={icon.id}
            type="button"
            role="radio"
            aria-checked={selected}
            title={icon.label}
            onClick={() => onChange(icon.id)}
            className={classNames(
              'flex min-h-11 w-full min-w-0 flex-col items-center gap-1 rounded-[10px] p-1.5 transition-colors',
              selected ? 'bg-[#E3EEF9] ring-1 ring-[#1673C4]' : 'hover:bg-[#EEF4FB]',
            )}
          >
            <PocketMoneyAvatar
              iconId={icon.id}
              variant="sticker"
              active={selected}
              animate={false}
              stickerColor={selected ? stickerColor : null}
              iconColor={selected ? iconColor : null}
              className="!h-11 !w-11 [&_svg]:!h-5 [&_svg]:!w-5"
            />
            <span className="w-full truncate text-center text-[0.65rem] text-[#5A6B84]">
              {icon.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
