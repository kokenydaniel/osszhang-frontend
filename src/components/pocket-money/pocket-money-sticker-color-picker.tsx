'use client';

import classNames from 'classnames';
import {
  POCKET_MONEY_ICON_COLOR_PRESETS,
  POCKET_MONEY_STICKER_BG_PRESETS,
  normalizeStickerHex,
} from '@/config/pocket-money-sticker-colors';

type PocketMoneyStickerColorPickerProps = {
  stickerColor: string | null;
  iconColor: string | null;
  onStickerColorChange: (hex: string | null) => void;
  onIconColorChange: (hex: string | null) => void;
};

function SwatchGrid({
  presets,
  value,
  onChange,
  allowClear,
}: {
  presets: readonly { hex: string; label: string }[];
  value: string | null;
  onChange: (hex: string | null) => void;
  allowClear?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {allowClear ? (
        <button
          type="button"
          title="Alapértelmezett"
          onClick={() => onChange(null)}
          className={classNames(
            'min-h-11 min-w-11 rounded-[10px] border border-dashed px-3 text-xs font-bold text-[#6E6A82]',
            value === null ? 'border-[#6D5DF6] bg-[#EFEDFD] text-[#5748D6]' : 'border-[#E6E3F2] hover:bg-[#F4F2FE]',
          )}
        >
          Auto
        </button>
      ) : null}
      {presets.map((p) => {
        const selected = value === p.hex.toUpperCase() || value === p.hex;
        return (
          <button
            key={p.hex}
            type="button"
            title={p.label}
            onClick={() => onChange(p.hex)}
            className={classNames(
              'h-11 w-11 shrink-0 rounded-[10px] border-2 transition-colors',
              selected ? 'border-[#6D5DF6] ring-2 ring-[#6D5DF6]/30' : 'border-[#E6E3F2]',
            )}
            style={{ backgroundColor: p.hex }}
          />
        );
      })}
    </div>
  );
}

export function PocketMoneyStickerColorPicker({
  stickerColor,
  iconColor,
  onStickerColorChange,
  onIconColorChange,
}: PocketMoneyStickerColorPickerProps) {
  const stickerInput = stickerColor ?? '#FCD34D';
  const iconInput = iconColor ?? '#78350F';

  return (
    <div className="space-y-4 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4">
      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">Matrica háttere (opcionális)</p>
        <SwatchGrid
          presets={POCKET_MONEY_STICKER_BG_PRESETS}
          value={normalizeStickerHex(stickerColor)}
          onChange={onStickerColorChange}
          allowClear
        />
        <label className="flex flex-wrap items-center gap-2 text-xs text-[#6E6A82]">
          <span className="shrink-0">Saját:</span>
          <input
            type="color"
            value={normalizeStickerHex(stickerColor) ?? stickerInput}
            onChange={(e) => onStickerColorChange(e.target.value.toUpperCase())}
            className="h-11 w-11 shrink-0 cursor-pointer rounded-[10px] border border-[#E6E3F2] bg-white"
          />
          {stickerColor ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center px-2 font-bold text-[#5748D6] hover:underline"
              onClick={() => onStickerColorChange(null)}
            >
              Törlés
            </button>
          ) : null}
        </label>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">Ikon színe (opcionális)</p>
        <SwatchGrid
          presets={POCKET_MONEY_ICON_COLOR_PRESETS}
          value={normalizeStickerHex(iconColor)}
          onChange={onIconColorChange}
          allowClear
        />
        <label className="flex flex-wrap items-center gap-2 text-xs text-[#6E6A82]">
          <span className="shrink-0">Saját:</span>
          <input
            type="color"
            value={normalizeStickerHex(iconColor) ?? iconInput}
            onChange={(e) => onIconColorChange(e.target.value.toUpperCase())}
            className="h-11 w-11 shrink-0 cursor-pointer rounded-[10px] border border-[#E6E3F2] bg-white"
          />
          {iconColor ? (
            <button type="button" className="inline-flex min-h-11 items-center px-2 font-bold text-[#5748D6] hover:underline" onClick={() => onIconColorChange(null)}>
              Törlés
            </button>
          ) : null}
        </label>
      </div>
    </div>
  );
}
