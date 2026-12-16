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
            'min-h-11 min-w-11 rounded-[10px] border border-dashed px-3 text-xs font-bold text-[#5A6B84]',
            value === null ? 'border-[#1673C4] bg-[#E3EEF9] text-[#125E9F]' : 'border-[#D9E2EF] hover:bg-[#EEF4FB]',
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
              selected ? 'border-[#1673C4] ring-2 ring-[#1673C4]/30' : 'border-[#D9E2EF]',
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
    <div className="space-y-4 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4">
      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">Matrica háttere (opcionális)</p>
        <SwatchGrid
          presets={POCKET_MONEY_STICKER_BG_PRESETS}
          value={normalizeStickerHex(stickerColor)}
          onChange={onStickerColorChange}
          allowClear
        />
        <label className="flex flex-wrap items-center gap-2 text-xs text-[#5A6B84]">
          <span className="shrink-0">Saját:</span>
          <input
            type="color"
            value={normalizeStickerHex(stickerColor) ?? stickerInput}
            onChange={(e) => onStickerColorChange(e.target.value.toUpperCase())}
            className="h-11 w-11 shrink-0 cursor-pointer rounded-[10px] border border-[#D9E2EF] bg-white"
          />
          {stickerColor ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center px-2 font-bold text-[#125E9F] hover:underline"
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
        <label className="flex flex-wrap items-center gap-2 text-xs text-[#5A6B84]">
          <span className="shrink-0">Saját:</span>
          <input
            type="color"
            value={normalizeStickerHex(iconColor) ?? iconInput}
            onChange={(e) => onIconColorChange(e.target.value.toUpperCase())}
            className="h-11 w-11 shrink-0 cursor-pointer rounded-[10px] border border-[#D9E2EF] bg-white"
          />
          {iconColor ? (
            <button type="button" className="inline-flex min-h-11 items-center px-2 font-bold text-[#125E9F] hover:underline" onClick={() => onIconColorChange(null)}>
              Törlés
            </button>
          ) : null}
        </label>
      </div>
    </div>
  );
}
