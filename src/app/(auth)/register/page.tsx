'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/useAuthStore';
import {
  Mail,
  Lock,
  ShieldCheck,
  Loader2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { AppLogo } from '@/components/layout/app-logo';
import { HELP } from '@/config/help';
import config from '@/config/config';

const MIN_PASSWORD_LENGTH = config.security.minPasswordLength;
import { motion } from 'motion/react';

export default function RegisterPage() {
  const router = useRouter();
  const { user, register } = useAuthStore();
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    username: '',
    password: '',
    password_confirmation: '',
    householdName: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      router.replace('/');
    }
  }, [router, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.password.length < MIN_PASSWORD_LENGTH) {
      setError(`A jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.`);
      return;
    }

    if (formData.password !== formData.password_confirmation) {
      setError('A két jelszó nem egyezik.');
      return;
    }

    setLoading(true);

    try {
      await register({
        first_name: formData.firstName,
        last_name: formData.lastName,
        username: formData.username.trim().toLowerCase(),
        password: formData.password,
        password_confirmation: formData.password_confirmation,
        household_name: formData.householdName,
      });
      router.replace('/');
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Hiba történt a regisztráció során.');
    } finally {
      setLoading(false);
    }
  };

  if (user) {
    return null;
  }

  return (
    <div className="min-h-dvh w-full bg-background relative overflow-x-clip">

      <div className="min-h-dvh flex items-center justify-center px-4 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-lg"
        >
          <div className="flex flex-col items-center mb-6">
            <Link href="/login" className="mb-5 inline-flex min-h-11 items-center">
              <AppLogo size="lg" />
            </Link>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E3F2] bg-[#EFEDFD] px-[9px] py-[2px] mb-3">
              <Sparkles size={12} className="text-[#5748D6]" strokeWidth={2.3} />
              <span className="text-xs font-bold text-[#5748D6]">
                Új háztartás
              </span>
            </div>
            <h1 className="text-center text-[28px] font-extrabold leading-tight tracking-tight text-[#211D33]">
              Indítsd el a <span className="text-[#6D5DF6]">családi pénztárcát</span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#6E6A82] text-center max-w-sm">
              Néhány adattal készíthetsz egy saját, privát háztartást — később meghívhatsz másokat.
            </p>
          </div>

          <div className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4">
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-5 rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm text-destructive"
              >
                {error}
              </motion.div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                  <Users size={14} className="text-[#5748D6]" strokeWidth={2.3} />
                  Adminisztrátor adatai
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <FieldLabel info={HELP.auth.lastName}>
                      Vezetéknév
                    </FieldLabel>
                    <Input
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      required
                      placeholder="Kovács"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <FieldLabel info={HELP.auth.firstName}>
                      Keresztnév
                    </FieldLabel>
                    <Input
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      required
                      placeholder="Ildi"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <FieldLabel info={HELP.auth.username}>
                    Felhasználónév
                  </FieldLabel>
                  <div className="relative">
                    <Mail
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                    />
                    <Input
                      type="text"
                      className="pl-9"
                      value={formData.username}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value.toLowerCase() })}
                      required
                      placeholder="pl. dani"
                      pattern="[a-z0-9_]{3,32}"
                      autoComplete="username"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        required
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <FieldLabel info={HELP.auth.passwordConfirm}>
                      Megerősítés
                    </FieldLabel>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                      />
                      <Input
                        type="password"
                        className="pl-9"
                        value={formData.password_confirmation}
                        onChange={(e) =>
                          setFormData({ ...formData, password_confirmation: e.target.value })
                        }
                        required
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#E6E3F2]">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
                  <ShieldCheck size={14} className="text-[#5748D6]" strokeWidth={2.3} />
                  Háztartás
                </div>
                <div className="space-y-1.5">
                  <FieldLabel info={HELP.auth.householdName}>
                    Megnevezés
                  </FieldLabel>
                  <Input
                    placeholder="Pl. Kovács Család"
                    value={formData.householdName}
                    onChange={(e) => setFormData({ ...formData, householdName: e.target.value })}
                    required
                  />
                  <p className="text-xs leading-snug text-[#6E6A82]">
                    Bármikor változtatható a beállításokban.
                  </p>
                </div>
              </div>

              <Button type="submit" disabled={loading} size="lg" className="w-full">
                {loading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    Háztartás létrehozása
                    <ArrowRight size={16} />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 text-center">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-bold leading-snug text-[#5748D6] hover:text-[#211D33] transition-colors"
              >
                <ArrowLeft size={16} /> Vissza a bejelentkezéshez
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
