import {
  Banknote,
  Car,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  PiggyBank,
  Plane,
  ShieldCheck,
  Smartphone,
  Target,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design';

export interface SavingsItemIcon {
  icon: LucideIcon;
  tone: IconPodTone;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

const NAME_RULES: Array<{ hints: string[]; icon: LucideIcon; tone: IconPodTone }> = [
  { hints: ['vesztartalek', 'tartalek', 'biztonsag'], icon: ShieldCheck, tone: 'success' },
  { hints: ['utaz', 'nyaral', 'repul'], icon: Plane, tone: 'info' },
  { hints: ['auto', 'kocsi'], icon: Car, tone: 'warning' },
  { hints: ['lakas', 'haz', 'otthon', 'felujit'], icon: Home, tone: 'primary' },
  { hints: ['egeszseg', 'eletbiztosit'], icon: HeartPulse, tone: 'danger' },
  { hints: ['tanul', 'iskola', 'kepzes', 'egyetem'], icon: GraduationCap, tone: 'info' },
  { hints: ['nyugdij', 'nyesz', 'penztar', 'tbsz'], icon: Landmark, tone: 'primary' },
  { hints: ['revolut', 'wise', 'paypal'], icon: Smartphone, tone: 'info' },
  { hints: ['keszpenz', 'cash', 'penztarca'], icon: Banknote, tone: 'success' },
  { hints: ['bank', 'mbh', 'otp', 'erste', 'k&h', 'raiffeisen', 'cib', 'unicredit'], icon: Landmark, tone: 'primary' },
  { hints: ['deviza', 'eur', 'usd', 'dollar', 'euro'], icon: Globe, tone: 'info' },
];

/**
 * Varied icon per savings item type/name (design: no single repeated
 * glyph). Name hints win; otherwise the item kind decides.
 */
export function savingsItemIcon(
  name: string,
  kind: 'account' | 'goal' | 'investment',
  currency?: string,
): SavingsItemIcon {
  const normalized = normalize(name);
  for (const rule of NAME_RULES) {
    if (rule.hints.some((hint) => normalized.includes(hint))) {
      return { icon: rule.icon, tone: rule.tone };
    }
  }
  if (currency && currency !== 'HUF') return { icon: Globe, tone: 'info' };
  if (kind === 'goal') return { icon: Target, tone: 'primary' };
  if (kind === 'investment') return { icon: TrendingUp, tone: 'success' };
  return { icon: Wallet, tone: 'primary' };
}

export const SAVINGS_FALLBACK_ICON: SavingsItemIcon = { icon: PiggyBank, tone: 'primary' };
