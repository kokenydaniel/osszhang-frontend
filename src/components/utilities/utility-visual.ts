import {
  Building2,
  Droplets,
  Flame,
  Receipt,
  Repeat,
  ShieldCheck,
  Smartphone,
  Thermometer,
  Trash2,
  Tv,
  Waves,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design';

export interface UtilityVisual {
  icon: LucideIcon;
  tone: IconPodTone;
}

const RULES: Array<{ pattern: RegExp; visual: UtilityVisual }> = [
  { pattern: /villany|áram|elektrom|eon|mvm.*áram/i, visual: { icon: Zap, tone: 'warning' } },
  { pattern: /gáz/i, visual: { icon: Flame, tone: 'danger' } },
  { pattern: /csatorna|szennyvíz/i, visual: { icon: Waves, tone: 'info' } },
  { pattern: /víz/i, visual: { icon: Droplets, tone: 'info' } },
  { pattern: /fűtés|távhő|hőszolgáltat/i, visual: { icon: Thermometer, tone: 'warning' } },
  { pattern: /internet|wifi|net\b/i, visual: { icon: Wifi, tone: 'primary' } },
  { pattern: /telefon|mobil/i, visual: { icon: Smartphone, tone: 'primary' } },
  { pattern: /\btv\b|tévé|televízió|kábel/i, visual: { icon: Tv, tone: 'info' } },
  { pattern: /kuka|kommunális|kommunalis|szelektív|szelektiv|szemét|szemet|szemétszállítás|hulladék|hulladek|hulladékszállítás|hulladékgazdálkodás|köztisztaság|koztisztasag|\bmohu\b/i, visual: { icon: Trash2, tone: 'success' } },
  { pattern: /közös költség|társasház/i, visual: { icon: Building2, tone: 'primary' } },
  { pattern: /biztosítás/i, visual: { icon: ShieldCheck, tone: 'success' } },
  { pattern: /előfizetés|havidíj/i, visual: { icon: Repeat, tone: 'warning' } },
];

/** Icon pod per utility type (free-text bill name), receipt as fallback. */
export function utilityVisual(type: string): UtilityVisual {
  return RULES.find((rule) => rule.pattern.test(type))?.visual ?? { icon: Receipt, tone: 'neutral' };
}
