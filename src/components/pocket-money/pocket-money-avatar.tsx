'use client';

import classNames from 'classnames';
import { motion } from 'motion/react';
import { resolvePocketMoneyIcon } from '@/config/pocket-money-icons';
import {
  iconColorStyle,
  isValidStickerHex,
  stickerBackgroundStyle,
} from '@/config/pocket-money-sticker-colors';

type PocketMoneyAvatarProps = {
  iconId: string;
  size?: 'sm' | 'md' | 'lg' | 'sticker';
  variant?: 'default' | 'sticker';
  className?: string;
  active?: boolean;
  animate?: boolean;
  stickerColor?: string | null;
  iconColor?: string | null;
};

const sizeClasses: Record<'sm' | 'md' | 'lg' | 'sticker', string> = {
  sm: 'h-8 w-8 [&_svg]:h-4 [&_svg]:w-4 rounded-lg',
  md: 'h-10 w-10 [&_svg]:h-5 [&_svg]:w-5 rounded-[10px]',
  lg: 'h-12 w-12 [&_svg]:h-6 [&_svg]:w-6 rounded-[10px]',
  sticker: 'h-[4.25rem] w-[4.25rem] [&_svg]:h-9 [&_svg]:w-9 sm:h-[4.75rem] sm:w-[4.75rem] sm:[&_svg]:h-10 sm:[&_svg]:w-10',
};

const STICKER_PALETTES = [
  { bg: 'bg-[#FDF0DC]', icon: 'text-[#9A5F04]' },
  { bg: 'bg-[#E3F0FB]', icon: 'text-[#1D5F9E]' },
  { bg: 'bg-[#E3EEF9]', icon: 'text-[#125E9F]' },
  { bg: 'bg-[#E7F6EE]', icon: 'text-[#177A4C]' },
  { bg: 'bg-[#FDEBEC]', icon: 'text-[#B42332]' },
  { bg: 'bg-[#F7F9FC]', icon: 'text-[#13233B]' },
];

function paletteForIcon(iconId: string) {
  let hash = 0;
  for (let i = 0; i < iconId.length; i++) hash = (hash + iconId.charCodeAt(i) * (i + 1)) % 9973;
  return STICKER_PALETTES[hash % STICKER_PALETTES.length];
}

function StickerFace({
  iconClassName,
  customIconStyle,
  Lucide,
  ReactIcon,
}: {
  iconClassName: string;
  customIconStyle?: React.CSSProperties;
  Lucide: ReturnType<typeof resolvePocketMoneyIcon>['lucide'];
  ReactIcon: ReturnType<typeof resolvePocketMoneyIcon>['reactIcon'];
}) {
  return (
    <>
      <span className={classNames('relative z-10', iconClassName)} style={customIconStyle}>
        {Lucide ? <Lucide strokeWidth={2.5} /> : ReactIcon ? <ReactIcon /> : null}
      </span>
    </>
  );
}

export function PocketMoneyAvatar({
  iconId,
  size = 'md',
  variant = 'default',
  className,
  active,
  animate = true,
  stickerColor,
  iconColor,
}: PocketMoneyAvatarProps) {
  const def = resolvePocketMoneyIcon(iconId);
  const Lucide = def.lucide;
  const ReactIcon = def.reactIcon;
  const isSticker = variant === 'sticker' || size === 'sticker';
  const resolvedSize = isSticker ? 'sticker' : size;
  const palette = paletteForIcon(iconId);
  const customBg = isValidStickerHex(stickerColor) ? stickerColor : null;
  const customIcon = isValidStickerHex(iconColor) ? iconColor : null;
  const bgStyle = stickerBackgroundStyle(customBg);
  const icStyle = iconColorStyle(customIcon);

  const stickerClasses = classNames(
    'relative inline-flex shrink-0 items-center justify-center overflow-hidden',
    sizeClasses[resolvedSize],
    'rounded-full',
    !bgStyle && palette.bg,
    'border border-[#D9E2EF]',
    active && ['ring-2 ring-[#1673C4]', 'z-10'],
    className,
  );

  const defaultClasses = classNames(
    'relative inline-flex shrink-0 items-center justify-center rounded-[10px] border text-[#125E9F]',
    'bg-[#E3EEF9] border-[#D9E2EF] transition-colors',
    sizeClasses[resolvedSize],
    active && 'border-[#1673C4] ring-2 ring-[#1673C4]/30',
    className,
  );

  if (!isSticker) {
    const smBg = stickerBackgroundStyle(customBg);
    const smIcon = iconColorStyle(customIcon);
    return (
      <span className={defaultClasses} style={smBg} title={def.label} aria-hidden>
        <span style={smIcon} className={!smIcon ? undefined : 'flex items-center justify-center'}>
          {Lucide ? <Lucide strokeWidth={2} /> : ReactIcon ? <ReactIcon /> : null}
        </span>
      </span>
    );
  }

  const face = (
    <StickerFace
      iconClassName={customIcon ? '' : palette.icon}
      customIconStyle={icStyle}
      Lucide={Lucide}
      ReactIcon={ReactIcon}
    />
  );

  const motionProps = {
    title: def.label,
    'aria-hidden': true as const,
    className: stickerClasses,
    style: bgStyle,
    initial: false as const,
    animate: {
      rotate: active ? -6 : -2,
      scale: active ? 1.07 : 1,
      y: active ? -3 : 0,
    },
    whileHover: { rotate: -8, scale: 1.09, y: -4 },
    transition: { type: 'spring' as const, stiffness: 380, damping: 24 },
  };

  if (animate) {
    return <motion.span {...motionProps}>{face}</motion.span>;
  }

  return (
    <span
      className={classNames(stickerClasses, 'transition-transform duration-300', active && '-rotate-6 scale-[1.07]')}
      style={bgStyle}
      title={def.label}
      aria-hidden
    >
      {face}
    </span>
  );
}
