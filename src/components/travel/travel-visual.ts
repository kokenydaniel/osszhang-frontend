import {
  BedDouble,
  Bus,
  Car,
  Package,
  Plane,
  Route,
  ShieldCheck,
  Ticket,
  TrainFront,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design';

export interface TravelVisual {
  icon: LucideIcon;
  tone: IconPodTone;
}

const TRANSPORT: Record<string, TravelVisual> = {
  car: { icon: Car, tone: 'primary' },
  plane: { icon: Plane, tone: 'info' },
  train: { icon: TrainFront, tone: 'success' },
  bus: { icon: Bus, tone: 'warning' },
  mixed: { icon: Route, tone: 'primary' },
};

/** Icon pod per transport mode (plan detail or saved-plan record). */
export function transportVisual(mode: string | null | undefined): TravelVisual {
  return TRANSPORT[mode ?? ''] ?? { icon: Route, tone: 'neutral' };
}

const COST_CATEGORY: Record<string, TravelVisual> = {
  transport: { icon: Route, tone: 'primary' },
  accommodation: { icon: BedDouble, tone: 'info' },
  food: { icon: UtensilsCrossed, tone: 'warning' },
  activities: { icon: Ticket, tone: 'success' },
  insurance: { icon: ShieldCheck, tone: 'success' },
  miscellaneous: { icon: Package, tone: 'neutral' },
};

/** Icon pod per travel cost category. */
export function costCategoryVisual(category: string): TravelVisual {
  return COST_CATEGORY[category] ?? { icon: Package, tone: 'neutral' };
}
