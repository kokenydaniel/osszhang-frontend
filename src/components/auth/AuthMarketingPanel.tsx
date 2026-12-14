'use client';

import { dayjs } from '@/utils/dates';
import {
  ArrowDownRight,
  ArrowUpRight,
  Gauge,
  Home,
  Layers3,
  Lock,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppLogo } from '@/components/layout/app-logo';
import { Sparkline } from '@/components/design/Sparkline';
import { APP_DESCRIPTION, APP_TAGLINE } from '@/config/branding';
import classNames from 'classnames';

const highlights = [
  {
    icon: Layers3,
    title: 'Minden modul egy helyen',
    text: 'Költségvetés, rezsi, megtakarítás és tartozások összekapcsolva.',
    tone: 'bg-[#EFEDFD] text-[#5748D6]',
  },
  {
    icon: Users,
    title: 'Közös háztartás',
    text: 'Több tag, egy átlátható pénzügyi kép — privát marad.',
    tone: 'bg-[#E8F1FC] text-[#1F5FA8]',
  },
  {
    icon: Lock,
    title: 'Csak a tiétek',
    text: 'Nincs reklám, nincs adat-eladás — családi rendszer.',
    tone: 'bg-[#E7F6EE] text-[#177A4C]',
  },
];

const modules = [
  { icon: Wallet, label: 'Költségvetés', tone: 'text-primary bg-primary/10' },
  { icon: Home, label: 'Rezsi', tone: 'text-sky-700 bg-sky-100/80' },
  { icon: PiggyBank, label: 'Megtakarítás', tone: 'text-emerald-700 bg-emerald-100/80' },
  { icon: TrendingDown, label: 'Tartozások', tone: 'text-rose-700 bg-rose-100/80' },
  { icon: Gauge, label: 'Közműórák', tone: 'text-amber-700 bg-amber-100/80' },
  { icon: TrendingUp, label: 'Vállalkozás', tone: 'text-violet-700 bg-violet-100/80' },
];

const cashflowTrend = [420, 480, 445, 510, 498, 560, 542, 610, 588, 642];
const savingsTrend = [980, 995, 1010, 1005, 1040, 1065, 1080, 1110, 1145, 1180];

function AuthPreviewMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[420px] xl:max-w-none">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-[10px] border border-[#E6E3F2] bg-white"
      >
        <div className="relative border-b border-[#E6E3F2] px-[22px] py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-muted-foreground">
                Irányítópult
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">Kovács háztartás</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-[8px] border border-[#E6E3F2] bg-[#FAF9FF] px-2.5 py-1 text-[11px] font-bold leading-none tabular-nums text-[#6E6A82]">
                2026. máj.
              </span>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-bold leading-none text-primary-foreground">
                KI
              </span>
            </div>
          </div>
        </div>

        <div className="relative space-y-3 p-[22px]">
          <div className="rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD]/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-muted-foreground">
                  Havi egyenleg
                </p>
                <p className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                  842 500 Ft
                </p>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#E7F6EE] px-[9px] py-[2px] text-xs font-bold leading-[18px] text-[#177A4C]">
                  <ArrowUpRight size={12} strokeWidth={2.5} />
                  +4,2% az előző hónaphoz
                </span>
              </div>
              <Sparkline
                values={cashflowTrend}
                width={92}
                height={34}
                stroke="oklch(0.56 0.24 275)"
                fill="oklch(0.56 0.24 275 / 0.18)"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-muted-foreground">
                Kiadás
              </p>
              <p className="mt-1 text-base font-semibold tabular-nums text-foreground">318 200 Ft</p>
              <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold leading-[18px] text-[#B42332]">
                <ArrowDownRight size={12} strokeWidth={2.5} />
                −2,1%
              </span>
            </div>
            <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-muted-foreground">
                Megtakarítás
              </p>
              <p className="mt-1 text-base font-semibold tabular-nums text-foreground">1,2 M Ft</p>
              <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold leading-[18px] text-[#177A4C]">
                <ArrowUpRight size={12} strokeWidth={2.5} />
                +18%
              </span>
            </div>
          </div>

          <div className="rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-muted-foreground">
                Költségvetés kihasználtság
              </p>
              <span className="text-xs font-bold leading-none tabular-nums text-[#211D33]">68%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full w-[68%] rounded-full bg-[#6D5DF6]" />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {modules.slice(0, 4).map(({ icon: Icon, label, tone }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E3F2] bg-white px-[9px] py-[2px] text-xs font-bold leading-[18px] text-[#211D33]"
                >
                  <span className={classNames('flex h-3.5 w-3.5 items-center justify-center rounded-full', tone)}>
                    <Icon size={8} strokeWidth={2.5} />
                  </span>
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, x: 16, y: 12 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: 0.55, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="absolute -right-2 xl:-right-5 bottom-8 w-[11.5rem] rounded-[10px] border border-[#E6E3F2] bg-white p-4"
      >
        <p className="text-[11px] font-bold uppercase tracking-[0.06em] leading-snug text-muted-foreground">
          Megtakarítás trend
        </p>
        <Sparkline
          values={savingsTrend}
          width={150}
          height={36}
          stroke="oklch(0.65 0.18 150)"
          fill="oklch(0.65 0.18 150 / 0.18)"
          className="mt-2 w-full"
        />
        <p className="mt-2 text-sm font-semibold tabular-nums text-emerald-700">+18,4% / év</p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4, delay: 0.38 }}
        className="absolute -left-1 xl:-left-4 top-10 rounded-full border border-[#E6E3F2] bg-[#E7F6EE] px-3 py-1.5 text-[11px] font-bold leading-none text-[#177A4C]"
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500/50 opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
          </span>
          Élő szinkron
        </span>
      </motion.div>
    </div>
  );
}

export function AuthMarketingPanel() {
  const taglineLead = APP_TAGLINE.split(',')[0];
  const taglineAccent = APP_TAGLINE.split(',')[1]?.trim() ?? 'egy helyen.';

  return (
    <div className="relative hidden lg:flex min-h-screen flex-col overflow-hidden px-10 xl:px-14 py-10 xl:py-12">
      <div className="absolute inset-0 -z-10 bg-[#F7F8FA]" />

      <div className="relative z-10">
        <AppLogo size="md" />
      </div>

      <div className="relative z-10 flex flex-1 items-center py-8 xl:py-10">
        <div className="grid w-full gap-10 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:gap-12 2xl:gap-16 xl:items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-lg"
          >
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E3F2] bg-[#EFEDFD] px-[9px] py-[2px]">
              <Sparkles size={12} className="text-primary" strokeWidth={2.3} />
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] leading-none text-[#5748D6]">
                Családi pénzügyek
              </span>
            </div>

            <h2 className="mt-5 text-[2.65rem] xl:text-[3.15rem] 2xl:text-[3.35rem] font-semibold tracking-tight text-foreground leading-[1.02]">
              {taglineLead},
              <br />
              <span className="text-[#6D5DF6]">{taglineAccent}</span>
            </h2>

            <p className="mt-5 text-[0.98rem] xl:text-base text-muted-foreground/90 leading-relaxed max-w-md">
              {APP_DESCRIPTION}
            </p>

            <div className="mt-8 space-y-3">
              {highlights.map(({ icon: Icon, title, text, tone }, i) => (
                <motion.div
                  key={title}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, delay: 0.12 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                  className="group flex items-center gap-3 rounded-[10px] border border-[#E6E3F2] bg-white p-4 transition-colors hover:bg-[#FAF9FF]"
                >
                  <div
                    className={classNames(
                      'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px]',
                      tone,
                    )}
                  >
                    <Icon size={18} strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug text-[#211D33]">{title}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">{text}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="relative xl:pl-2"
          >
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            >
              <AuthPreviewMockup />
            </motion.div>
          </motion.div>
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-4 border-t border-border/50 pt-5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck size={14} className="text-primary" />
          Privát családi rendszer · {dayjs().year()}
        </span>
        <span className="hidden xl:inline text-muted-foreground/80">6 modul · 1 háztartás · korlátlan áttekintés</span>
      </div>
    </div>
  );
}
