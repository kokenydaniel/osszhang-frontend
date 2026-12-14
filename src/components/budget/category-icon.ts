import {
  Car,
  Heart,
  HeartPulse,
  Home,
  PiggyBank,
  ReceiptText,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Trash2,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

/** Single category → icon mapping shared by category cards and the summary. */
export function budgetCategoryIcon(name: string): LucideIcon {
  const n = name.toLocaleLowerCase('hu');
  if (/kuka|kommunális|kommunalis|szelektív|szelektiv|szemét|szemet|szemétszállítás|hulladék|hulladek|hulladékszállítás|hulladékgazdálkodás|köztisztaság|koztisztasag|\bmohu\b/.test(n)) return Trash2;
  if (/lakhat|rezsi|otthon/.test(n)) return Home;
  if (/élelmiszer|kaja|bevásárl/.test(n)) return ShoppingCart;
  if (/autó|közlek/.test(n)) return Car;
  if (/gyerek/.test(n)) return Heart;
  if (/egészség/.test(n)) return HeartPulse;
  if (/előfizet/.test(n)) return Wallet;
  if (/tartozás|hitel/.test(n)) return ReceiptText;
  if (/biztosítás/.test(n)) return ShieldCheck;
  if (/szórakoz/.test(n)) return Sparkles;
  return PiggyBank;
}
