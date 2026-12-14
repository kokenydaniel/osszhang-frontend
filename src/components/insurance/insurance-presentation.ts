import {
  Car,
  Gem,
  HeartPulse,
  Home,
  Plane,
  Scale,
  Shield,
  ShieldPlus,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design';
import type { InsurancePolicy } from '@/types/insurance';

/**
 * Icon pod per policy kind. Only life/investment is a stored kind;
 * the rest is read from the policy name (presentation only — no
 * figure ever depends on this). Unknown names keep the shield.
 */
const RULES: Array<{ pattern: RegExp; icon: LucideIcon; tone: IconPodTone }> = [
  { pattern: /lakás|otthon|ház|ingatlan/i, icon: Home, tone: 'primary' },
  { pattern: /autó|casco|kgfb|gépjármű|kocsi/i, icon: Car, tone: 'info' },
  { pattern: /utas|utazás/i, icon: Plane, tone: 'info' },
  { pattern: /egészség/i, icon: HeartPulse, tone: 'success' },
  { pattern: /baleset/i, icon: ShieldPlus, tone: 'warning' },
  { pattern: /élet/i, icon: HeartPulse, tone: 'primary' },
  { pattern: /felelősség/i, icon: Scale, tone: 'neutral' },
  { pattern: /vagyon|érték/i, icon: Gem, tone: 'warning' },
];

export function policyPresentation(
  policy: Pick<InsurancePolicy, 'name' | 'policyKind'>,
): { icon: LucideIcon; tone: IconPodTone } {
  if (policy.policyKind === 'life_investment') return { icon: TrendingUp, tone: 'primary' };
  const rule = RULES.find((r) => r.pattern.test(policy.name));
  return rule ? { icon: rule.icon, tone: rule.tone } : { icon: Shield, tone: 'primary' };
}

/**
 * Solid coverage bar colour: the fuller the cover, the calmer —
 * red under half, orange while a gap remains, green when covered.
 */
export function coverageBarClass(coveragePercent: number): string {
  if (coveragePercent >= 100) return 'bg-[#1E9E6A]';
  if (coveragePercent >= 50) return 'bg-[#E8890C]';
  return 'bg-[#DE3B4B]';
}
