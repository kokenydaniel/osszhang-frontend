'use client';

import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import { CheckCircle2, Info, Lock, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import classNames from 'classnames';
import { AppLogo } from '@/components/layout/app-logo';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';

/**
 * Centered card shell shared by the public auth pages (register,
 * forgot/reset password, invitation accept). Keeps the Összhang purple
 * identity and the mobile-first spacing of the register page: full-width
 * card with 16px padding on phones, 22px from sm up, 44px touch targets.
 */
export function AuthShell({
  badgeIcon: BadgeIcon,
  badgeLabel,
  title,
  subtitle,
  children,
}: {
  badgeIcon: LucideIcon;
  badgeLabel: string;
  title: ReactNode;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-background">
      <div className="flex min-h-dvh items-center justify-center px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full min-w-0 max-w-lg"
        >
          <div className="mb-6 flex flex-col items-center">
            <Link href="/login" className="mb-5 inline-flex min-h-11 items-center">
              <AppLogo size="lg" />
            </Link>
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#E6E3F2] bg-[#EFEDFD] px-[9px] py-[2px]">
              <BadgeIcon size={12} className="shrink-0 text-[#5748D6]" strokeWidth={2.3} />
              <span className="text-xs font-bold leading-[18px] text-[#5748D6]">{badgeLabel}</span>
            </div>
            <h1 className="max-w-full text-center text-[28px] font-extrabold leading-tight tracking-tight text-[#211D33] [overflow-wrap:anywhere]">
              {title}
            </h1>
            <p className="mt-2 max-w-sm text-center text-sm leading-relaxed text-[#6E6A82]">
              {subtitle}
            </p>
          </div>

          <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4">
            {children}
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export function AuthAlert({
  tone,
  children,
}: {
  tone: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  const styles = {
    error: 'border-destructive/30 bg-[#FDEBEC]/60 text-destructive',
    success: 'border-[#BFE6D2] bg-[#E7F6EE] text-[#177A4C]',
    info: 'border-[#E6E3F2] bg-[#FAF9FF] text-[#211D33]',
  } as const;
  const Icon = tone === 'success' ? CheckCircle2 : Info;
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      role={tone === 'error' ? 'alert' : 'status'}
      className={classNames(
        'flex items-start gap-2 rounded-[8px] border px-3 py-2.5 text-sm leading-relaxed',
        styles[tone],
      )}
    >
      {tone !== 'error' && <Icon size={16} className="mt-0.5 shrink-0" aria-hidden />}
      <span className="min-w-0">{children}</span>
    </motion.div>
  );
}

export function AuthFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-[13px] font-medium leading-snug text-destructive">
      {message}
    </p>
  );
}

/** Label + icon input, icon and text always on one line, 44px on mobile. */
export function AuthIconField({
  label,
  info,
  icon: Icon,
  error,
  inputProps,
}: {
  label: string;
  info?: string;
  icon: LucideIcon;
  error?: string;
  inputProps: ComponentProps<'input'>;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <FieldLabel info={info}>{label}</FieldLabel>
      <div className="relative">
        <Icon
          size={16}
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <Input className="pl-9" aria-invalid={error ? true : undefined} {...inputProps} />
      </div>
      <AuthFieldError message={error} />
    </div>
  );
}

export function AuthPasswordField({
  label,
  info,
  error,
  inputProps,
}: {
  label: string;
  info?: string;
  error?: string;
  inputProps: ComponentProps<'input'>;
}) {
  return (
    <AuthIconField
      label={label}
      info={info}
      icon={Lock}
      error={error}
      inputProps={{ type: 'password', placeholder: '••••••••', ...inputProps }}
    />
  );
}

/** Simple e-mail shape check for form validation (backend re-validates). */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
