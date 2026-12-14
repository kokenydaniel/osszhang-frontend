import {
  Banknote,
  Camera,
  CreditCard,
  ShoppingBag,
  Store,
  Tent,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design';

export interface ChannelVisual {
  icon: LucideIcon;
  tone: IconPodTone;
}

const RULES: Array<{ pattern: RegExp; visual: ChannelVisual }> = [
  { pattern: /shopify|webshop|webáruház/i, visual: { icon: ShoppingBag, tone: 'primary' } },
  { pattern: /meska|etsy/i, visual: { icon: Store, tone: 'warning' } },
  { pattern: /piac|vásár/i, visual: { icon: Tent, tone: 'success' } },
  { pattern: /instagram|facebook|közösségi/i, visual: { icon: Camera, tone: 'info' } },
  { pattern: /sumup/i, visual: { icon: CreditCard, tone: 'info' } },
  { pattern: /barion|kártya/i, visual: { icon: Wallet, tone: 'primary' } },
  { pattern: /készpénz|\bkp\b/i, visual: { icon: Banknote, tone: 'success' } },
  { pattern: /privát|ismerős/i, visual: { icon: User, tone: 'neutral' } },
];

/** Icon pod per sales channel (free-text channel name). */
export function channelVisual(channel: string): ChannelVisual {
  return RULES.find((rule) => rule.pattern.test(channel))?.visual ?? { icon: ShoppingBag, tone: 'neutral' };
}
