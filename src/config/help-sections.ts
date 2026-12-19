import type { LucideIcon } from 'lucide-react';
import {
  Briefcase,
  Home,
  LayoutDashboard,
  Wallet,
} from 'lucide-react';
import type { IconPodTone } from '@/components/design/IconPod';

export type HelpSectionId = 'general' | 'finance' | 'household' | 'business';

export type HelpSectionConfig = {
  id: HelpSectionId;
  slug: string;
  title: string;
  description: string;
  cardTeaser: string;
  icon: LucideIcon;
  tone: IconPodTone;
  gradient: string;
  topicIds: string[];
};

export const HELP_SECTIONS: HelpSectionConfig[] = [
  {
    id: 'general',
    slug: 'altalanos',
    title: 'Általános',
    description: 'Irányítópult, kasszák, beállítások, csomagok és alapvető app-ismeretek.',
    cardTeaser: 'Kezdés, háztartás, modulok, előfizetés, adatimport és kategóriák.',
    icon: LayoutDashboard,
    tone: 'primary',
    gradient: 'bg-[#0B3D6E]',
    topicIds: ['dashboard', 'wallets', 'settings', 'subscription', 'data_import', 'budget_categories'],
  },
  {
    id: 'finance',
    slug: 'penzugyek',
    title: 'Pénzügyek',
    description: 'Költségvetés, megtakarítás, tartozások és minden pénzügyi modul részletesen.',
    cardTeaser: 'Költségvetés, megtakarítás, hitel, kintlévőség, zsebpénz, biztosítás, bérbeadás.',
    icon: Wallet,
    tone: 'info',
    gradient: 'bg-[#1673C4]',
    topicIds: ['budget', 'savings', 'debts', 'receivables', 'pocket_money', 'insurance', 'rental'],
  },
  {
    id: 'household',
    slug: 'haztartas',
    title: 'Háztartás',
    description: 'Rezsi és közművek egy oldalon: számlák, óraállások, elszámolás és AI teendők.',
    cardTeaser: 'Számla és óra egy helyen, megosztás, sablonok, dokumentumfeltöltés és AI teendők.',
    icon: Home,
    tone: 'success',
    gradient: 'bg-[#1E9E6A]',
    topicIds: ['utilities', 'meters'],
  },
  {
    id: 'business',
    slug: 'vallalkozas',
    title: 'Vállalkozás',
    description: 'Rendelések, bevételek, webshop importok és éves vállalkozási kimutatások.',
    cardTeaser: 'Rendelésnapló, csatornák, AAM keret, könyvelési export, Shopify / WooCommerce import.',
    icon: Briefcase,
    tone: 'warning',
    gradient: 'bg-[#E8890C]',
    topicIds: ['business'],
  },
];

export const HELP_SECTION_BY_SLUG = Object.fromEntries(
  HELP_SECTIONS.map((section) => [section.slug, section]),
) as Record<string, HelpSectionConfig>;

export const HELP_SECTION_BY_ID = Object.fromEntries(
  HELP_SECTIONS.map((section) => [section.id, section]),
) as Record<HelpSectionId, HelpSectionConfig>;

export function helpSectionPath(slug: string): string {
  return `/help/${slug}`;
}

export function getHelpSectionBySlug(slug: string): HelpSectionConfig | undefined {
  return HELP_SECTION_BY_SLUG[slug];
}

export function getHelpSectionForTopic(topicId: string): HelpSectionConfig | undefined {
  return HELP_SECTIONS.find((section) => section.topicIds.includes(topicId));
}
