'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { isMaintenanceBlockedForUser } from '@/config/platform-feature-flags';
import { useAuthStore } from '@/stores/useAuthStore';
import { getApiErrorMessage } from '@/lib/api-client';
import { Mail, Lock, Loader2, ArrowRight, Users, ScanFace } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { AuthMarketingPanel } from '@/components/auth/AuthMarketingPanel';
import { AppLogo } from '@/components/layout/app-logo';
import { HELP } from '@/config/help';
import { passkeyErrorMessage, usePasskeysSupported } from '@/helpers/passkeys';
import { postLoginPath } from '@/utils/household-role';
import type { UserProfile } from '@/types';
import { motion } from 'motion/react';

interface LoginFormValues {
  identifier: string;
  password: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { user, login, loginWithPasskey } = useAuthStore();
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const passkeySupported = usePasskeysSupported();
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginFormValues>({ defaultValues: { identifier: '', password: '' } });

  // The Face ID button only appears where WebAuthn actually exists
  // (older iOS PWAs may not expose PublicKeyCredential). The password
  // form below is always visible as fallback.
  const landingPath = (loggedIn: UserProfile | null) =>
    isMaintenanceBlockedForUser(loggedIn) ? '/maintenance' : postLoginPath(loggedIn);

  useEffect(() => {
    if (!user) return;
    router.replace(landingPath(user));
  }, [router, user]);

  const onSubmit = async (values: LoginFormValues) => {
    setError('');
    try {
      // The backend accepts an e-mail address or the legacy username in
      // the same `username` field.
      const loggedIn = await login({
        username: values.identifier.trim().toLowerCase(),
        password: values.password,
      });
      router.replace(landingPath(loggedIn));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Hiba történt a bejelentkezés során.'));
    }
  };

  const handlePasskeyLogin = async () => {
    setError('');
    setPasskeyLoading(true);
    try {
      const loggedIn = await loginWithPasskey();
      router.replace(landingPath(loggedIn));
    } catch (err) {
      // Cancelled Face ID sheet / no passkey yet / server error: calm
      // message, password form stays right there.
      setError(
        passkeyErrorMessage(
          err,
          'A Face ID-s bejelentkezés nem sikerült. Próbáld újra, vagy lépj be jelszóval.',
        ),
      );
    } finally {
      setPasskeyLoading(false);
    }
  };

  if (user) {
    return null;
  }

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1.15fr)_460px] xl:grid-cols-[minmax(0,1.2fr)_480px] 2xl:grid-cols-[minmax(0,1.25fr)_500px]">
      <AuthMarketingPanel />

      <div className="relative flex flex-col justify-center border-[#E6E3F2] bg-white px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-12 lg:border-l">
        <div className="mb-8 lg:hidden">
          <AppLogo size="md" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mx-auto w-full min-w-0 max-w-sm"
        >
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-[#211D33]">Üdv újra</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6E6A82]">Lépj be a fiókodba a folytatáshoz.</p>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="mt-6 flex items-center gap-2 rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm leading-relaxed text-destructive"
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div className="space-y-1.5">
              <FieldLabel info={HELP.auth.username}>E-mail vagy felhasználónév</FieldLabel>
              <div className="relative">
                <Mail
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="text"
                  className="pl-9"
                  placeholder="pl. anna@pelda.hu"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  {...register('identifier', { required: true })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <FieldLabel info={HELP.auth.password}>Jelszó</FieldLabel>
              <div className="relative">
                <Lock
                  size={16}
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="password"
                  className="pl-9"
                  placeholder="••••••••"
                  autoComplete="current-password"
                  {...register('password', { required: true })}
                />
              </div>
              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="inline-flex min-h-11 items-center px-1 text-[13px] font-bold leading-snug text-[#5748D6] transition-colors hover:text-[#211D33]"
                >
                  Elfelejtetted a jelszavad?
                </Link>
              </div>
            </div>

            <Button type="submit" disabled={isSubmitting} size="lg" className="w-full">
              {isSubmitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <>
                  Bejelentkezés
                  <ArrowRight size={16} />
                </>
              )}
            </Button>
          </form>

          {passkeySupported && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="mt-3 w-full"
              disabled={passkeyLoading || isSubmitting}
              onClick={() => void handlePasskeyLogin()}
            >
              {passkeyLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <>
                  <ScanFace size={16} />
                  Bejelentkezés Face ID-val
                </>
              )}
            </Button>
          )}

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#E6E3F2]" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-white px-3 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                Még nem vagy fent
              </span>
            </div>
          </div>

          <Link
            href="/register"
            className="group block min-h-11 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4 transition-colors hover:bg-[#F4F2FE]"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]">
                <Users size={18} strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="inline-flex items-center gap-1.5 text-sm font-bold leading-snug text-[#211D33]">
                  Jelentkezés várólistára
                  <ArrowRight
                    size={14}
                    className="shrink-0 text-[#6D5DF6] transition-transform group-hover:translate-x-0.5"
                  />
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">
                  Jelentkezz új háztartással — jóváhagyás után lehet belépni. Meghívóval azonnal csatlakozhatsz.
                </p>
              </div>
            </div>
          </Link>

          <p className="mt-6 text-center text-xs leading-relaxed text-[#6E6A82]">
            Meghívót kaptál? A meghívóban lévő linkkel tudsz csatlakozni a háztartáshoz.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
