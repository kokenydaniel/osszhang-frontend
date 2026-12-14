'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { motion } from 'motion/react';

export default function LoginPage() {
  const router = useRouter();
  const { user, login, loginWithPasskey } = useAuthStore();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const passkeySupported = usePasskeysSupported();
  const [error, setError] = useState('');

  // The Face ID button only appears where WebAuthn actually exists
  // (older iOS PWAs may not expose PublicKeyCredential). The password
  // form below is always visible as fallback.
  useEffect(() => {
    if (!user) return;
    router.replace(isMaintenanceBlockedForUser(user) ? '/maintenance' : '/');
  }, [router, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedIn = await login({
        username: username.trim().toLowerCase(),
        password,
      });
      router.replace(isMaintenanceBlockedForUser(loggedIn) ? '/maintenance' : '/');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Hiba történt a bejelentkezés során.'));
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError('');
    setPasskeyLoading(true);
    try {
      const loggedIn = await loginWithPasskey();
      router.replace(isMaintenanceBlockedForUser(loggedIn) ? '/maintenance' : '/');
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
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,1.15fr)_460px] xl:grid-cols-[minmax(0,1.2fr)_480px] 2xl:grid-cols-[minmax(0,1.25fr)_500px] bg-background">
      <AuthMarketingPanel />

      <div className="relative flex flex-col justify-center px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-12 lg:border-l border-[#E6E3F2] bg-white">
        <div className="lg:hidden mb-8">
          <AppLogo size="md" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-sm mx-auto"
        >
          <h1 className="text-[28px] font-extrabold leading-tight tracking-tight text-[#211D33]">Üdv újra</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6E6A82]">Lépj be a fiókodba a folytatáshoz.</p>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm text-destructive flex items-center gap-2"
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <FieldLabel info={HELP.auth.username}>
                Felhasználónév
              </FieldLabel>
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
                <Input
                  type="text"
                  className="pl-9"
                  placeholder="pl. dani"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  required
                  autoComplete="username"
                  pattern="[a-z0-9_]{3,32}"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <FieldLabel info={HELP.auth.password}>
                Jelszó
              </FieldLabel>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                />
                <Input
                  type="password"
                  className="pl-9"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading} size="lg" className="w-full mt-2">
              {loading ? (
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
              className="w-full mt-3"
              disabled={passkeyLoading || loading}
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
              <span className="bg-white px-3 text-xs uppercase tracking-[0.06em] font-bold text-[#6E6A82]">
                Még nem vagy fent
              </span>
            </div>
          </div>

          <Link
            href="/register"
            className="group block rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4 hover:bg-[#F4F2FE] transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]">
                <Users size={18} strokeWidth={2} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold leading-snug text-[#211D33] inline-flex items-center gap-1.5">
                  Új háztartás létrehozása
                  <ArrowRight
                    size={14}
                    className="text-[#6D5DF6] transition-transform group-hover:translate-x-0.5"
                  />
                </p>
                <p className="text-[13px] text-[#6E6A82] mt-1 leading-relaxed">
                  Indítsd el a saját családi pénzügyi rendszered néhány perc alatt.
                </p>
              </div>
            </div>
          </Link>

          <p className="mt-6 text-center text-xs leading-relaxed text-[#6E6A82]">
            Új tagokat az adminisztrátor a beállításokban vehet fel.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
