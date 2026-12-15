'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Crown,
  Home,
  Loader2,
  Mail,
  TicketCheck,
  Users,
} from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { HELP } from '@/config/help';
import { HOUSEHOLD_ROLE_META } from '@/config/household-roles';
import config from '@/config/config';
import {
  AuthAlert,
  AuthFieldError,
  AuthIconField,
  AuthPasswordField,
  AuthShell,
  EMAIL_PATTERN,
} from '@/components/auth/auth-shell';

const MIN_PASSWORD_LENGTH = config.security.minPasswordLength;

interface RegisterFormValues {
  lastName: string;
  firstName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  householdName: string;
}

export default function RegisterPage() {
  const router = useRouter();
  const { user, register: registerAccount } = useAuthStore();
  const [error, setError] = useState('');
  const [waitlistedMessage, setWaitlistedMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    defaultValues: {
      lastName: '',
      firstName: '',
      email: '',
      password: '',
      passwordConfirmation: '',
      householdName: '',
    },
  });

  useEffect(() => {
    if (user) {
      router.replace('/');
    }
  }, [router, user]);

  const onSubmit = async (values: RegisterFormValues) => {
    setError('');
    try {
      const result = await registerAccount({
        first_name: values.firstName.trim(),
        last_name: values.lastName.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        password_confirmation: values.passwordConfirmation,
        household_name: values.householdName.trim(),
      });
      if (result.status === 'waitlisted') {
        // No auto-login: the account starts only after approval.
        setWaitlistedMessage(result.message);
        return;
      }
      router.replace('/');
    } catch (err) {
      setError(typeof err === 'string' ? err : 'Hiba történt a jelentkezés során.');
    }
  };

  if (user) {
    return null;
  }

  const owner = HOUSEHOLD_ROLE_META.admin;

  if (waitlistedMessage !== null) {
    return (
      <AuthShell
        badgeIcon={Clock3}
        badgeLabel="Várólista"
        title={
          <>
            Jelentkezésed <span className="text-[#6D5DF6]">megérkezett</span>
          </>
        }
        subtitle="Jóváhagyás után tudsz majd belépni ezzel az e-mail-címmel és jelszóval."
      >
        <div className="space-y-4">
          <AuthAlert tone="success">{waitlistedMessage}</AuthAlert>
          <div className="flex items-start gap-3 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4">
            <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]">
              <TicketCheck size={18} strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-snug text-[#211D33]">
                Meghívóval azonnal csatlakozhatsz
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">
                Ha egy meglévő háztartástól meghívó linket kaptál, azzal nem kell
                várnod: a link megnyitásával rögtön beléphetsz.
              </p>
            </div>
          </div>
          <Button asChild size="lg" className="w-full">
            <Link href="/login">
              <CheckCircle2 size={16} />
              Vissza a bejelentkezéshez
            </Link>
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      badgeIcon={Clock3}
      badgeLabel="Várólista"
      title={
        <>
          Jelentkezz a <span className="text-[#6D5DF6]">családi pénztárcára</span>
        </>
      }
      subtitle="Ez jelentkezés, nem azonnali regisztráció: jóváhagyás után lehet belépni. Meghívóval viszont azonnal csatlakozhatsz."
    >
      <div className="mb-5">
        <AuthAlert tone="info">
          Töltsd ki az adataidat, és várólistára kerülsz. A fiókod jóváhagyás
          után indul, addig nem tudsz belépni. Ha meghívó linked van, azt nyisd
          meg — azzal azonnal csatlakozhatsz.
        </AuthAlert>
      </div>
      {error && (
        <div className="mb-5">
          <AuthAlert tone="error">{error}</AuthAlert>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
            <Users size={14} className="shrink-0 text-[#5748D6]" strokeWidth={2.3} />
            A te adataid
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <FieldLabel info={HELP.auth.lastName}>Vezetéknév</FieldLabel>
              <Input
                placeholder="Kovács"
                autoComplete="family-name"
                aria-invalid={errors.lastName ? true : undefined}
                {...register('lastName', { required: 'Add meg a vezetéknevedet.' })}
              />
              <AuthFieldError message={errors.lastName?.message} />
            </div>
            <div className="min-w-0 space-y-1.5">
              <FieldLabel info={HELP.auth.firstName}>Keresztnév</FieldLabel>
              <Input
                placeholder="Anna"
                autoComplete="given-name"
                aria-invalid={errors.firstName ? true : undefined}
                {...register('firstName', { required: 'Add meg a keresztnevedet.' })}
              />
              <AuthFieldError message={errors.firstName?.message} />
            </div>
          </div>

          <AuthIconField
            label="E-mail-cím"
            info={HELP.auth.email}
            icon={Mail}
            error={errors.email?.message}
            inputProps={{
              type: 'email',
              placeholder: 'pl. anna@pelda.hu',
              autoComplete: 'email',
              autoCapitalize: 'none',
              autoCorrect: 'off',
              spellCheck: false,
              ...register('email', {
                required: 'Add meg az e-mail-címedet.',
                pattern: { value: EMAIL_PATTERN, message: 'Ez nem tűnik érvényes e-mail-címnek.' },
              }),
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AuthPasswordField
              label="Jelszó"
              info={HELP.auth.password}
              error={errors.password?.message}
              inputProps={{
                autoComplete: 'new-password',
                ...register('password', {
                  required: 'Adj meg egy jelszót.',
                  minLength: {
                    value: MIN_PASSWORD_LENGTH,
                    message: `A jelszó legalább ${MIN_PASSWORD_LENGTH} karakter legyen.`,
                  },
                }),
              }}
            />
            <AuthPasswordField
              label="Jelszó megerősítése"
              info={HELP.auth.passwordConfirm}
              error={errors.passwordConfirmation?.message}
              inputProps={{
                autoComplete: 'new-password',
                ...register('passwordConfirmation', {
                  required: 'Ismételd meg a jelszót.',
                  validate: (value) =>
                    value === getValues('password') || 'A két jelszó nem egyezik.',
                }),
              }}
            />
          </div>
        </div>

        <div className="space-y-3 border-t border-[#E6E3F2] pt-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82]">
            <Home size={14} className="shrink-0 text-[#5748D6]" strokeWidth={2.3} />
            Háztartás
          </div>
          <div className="min-w-0 space-y-1.5">
            <FieldLabel info={HELP.auth.householdName}>A háztartás neve</FieldLabel>
            <Input
              placeholder="Pl. Kovács család"
              aria-invalid={errors.householdName ? true : undefined}
              {...register('householdName', { required: 'Adj nevet a háztartásnak.' })}
            />
            <AuthFieldError message={errors.householdName?.message} />
            <p className="text-xs leading-snug text-[#6E6A82]">
              Bármikor változtatható a beállításokban.
            </p>
          </div>

          <div className="flex items-start gap-3 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4">
            <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]">
              <Crown size={18} strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-snug text-[#211D33]">
                Jóváhagyás után te leszel a háztartás tulajdonosa
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">
                {owner.summary} A többieket utána meghívóval tudod hozzáadni: lehetnek
                szerkesztők, csak nézők, vagy részleges résztvevők, akik csak a rezsit látják.
              </p>
              <p className="mt-1 text-xs italic leading-snug text-[#6E6A82]">
                Példa: {owner.example}
              </p>
            </div>
          </div>
        </div>

        <Button type="submit" disabled={isSubmitting} size="lg" className="w-full">
          {isSubmitting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <>
              Jelentkezés elküldése
              <ArrowRight size={16} />
            </>
          )}
        </Button>
      </form>

      <div className="mt-4 text-center">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-bold leading-snug text-[#5748D6] transition-colors hover:text-[#211D33]"
        >
          <ArrowLeft size={16} className="shrink-0" /> Vissza a bejelentkezéshez
        </Link>
      </div>
    </AuthShell>
  );
}
