import {
  Briefcase,
  Car,
  CreditCard,
  GraduationCap,
  HandCoins,
  Home,
  Landmark,
  Smartphone,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design';

/**
 * Icon pod per debt kind. Debts carry no type field, so the kind is
 * read from the name the household gave it (presentation only — no
 * figure ever depends on this). Unknown names keep the bank icon.
 */
const RULES: Array<{ pattern: RegExp; icon: LucideIcon; tone: IconPodTone }> = [
  { pattern: /lakás|jelzálog|otthon|ház|ingatlan/i, icon: Home, tone: 'primary' },
  { pattern: /autó|gépjármű|kocsi/i, icon: Car, tone: 'info' },
  { pattern: /hitelkártya|kártya/i, icon: CreditCard, tone: 'warning' },
  { pattern: /diák|tanulmány/i, icon: GraduationCap, tone: 'info' },
  { pattern: /személyi/i, icon: Wallet, tone: 'primary' },
  { pattern: /vállalkoz|üzleti|cég/i, icon: Briefcase, tone: 'neutral' },
  { pattern: /telefon|áruhitel|részletre|eszköz/i, icon: Smartphone, tone: 'success' },
  { pattern: /család|barát|anya|apa|testvér/i, icon: HandCoins, tone: 'success' },
];

export function debtPresentation(name: string): { icon: LucideIcon; tone: IconPodTone } {
  const rule = RULES.find((r) => r.pattern.test(name));
  return rule ? { icon: rule.icon, tone: rule.tone } : { icon: Landmark, tone: 'primary' };
}

/** Solid paid-off bar colour: red → purple → blue → green as it fills. */
export function debtProgressBarClass(progressPercent: number): string {
  if (progressPercent >= 100) return 'bg-[#1E9E6A]';
  if (progressPercent >= 75) return 'bg-[#2E7CD6]';
  if (progressPercent >= 25) return 'bg-[#6D5DF6]';
  return 'bg-[#DE3B4B]';
}
