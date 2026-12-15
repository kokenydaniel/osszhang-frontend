'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { ArrowLeft, ArrowRight, KeyRound, Loader2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { HELP } from '@/config/help';
import config from '@/config/config';
import { authFormErrorMessage } from '@/helpers/auth-form-error';
import {
  AuthAlert,
  AuthIconField,
  AuthPasswordField,
  AuthShell,
  EMAIL_PATTERN,
} from '@/components/auth/auth-shell';

const MIN_PASSWORD_LENGTH = config.security.minPasswordLength;

interface ResetPasswordFormValues {
  email: string;
  password: string;
  passwordConfirmation: string;
}

export function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const emailFromLink = searchParams.get('email') ?? '';
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    defaultValues: { email: emailFromLink, password: '', passwordConfirmation: '' },
  });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setError('');
    try {
      const [status, body] = await authClient.resetPassword({
        email: values.email.trim().toLowerCase(),
        token,
        password: values.password,
        password_confirmation: values.passwordConfirmation,
      });
      if (status !== StatusCodes.Http200) {
        setError(
          authFormErrorMessage(
            status,
            body,
            'Nem sikerült beállítani az új jelszót. Lehet, hogy a link lejárt — kérj újat.',
          ),
        );
        return;
      }
      setDone(true);
    } catch {
      setError('Nem érjük el a szervert. Ellenőrizd a kapcsolatot, majd próbáld újra.');
    }
  };

  return (
    <AuthShell
      badgeIcon={KeyRound}
      badgeLabel="Új jelszó"
      title="Állíts be új jelszót"
      subtitle={`Az új jelszó legalább ${MIN_PASSWORD_LENGTH} karakter legyen. Utána az e-mail-címeddel és az új jelszóval tudsz belépni.`}
    >
      {error && (
        <div className="mb-5">
          <AuthAlert tone="error">{error}</AuthAlert>
        </div>
      )}

      {!token && !done && (
        <div className="mb-5">
          <AuthAlert tone="error">
            Hiányzik a visszaállító link kódja. Nyisd meg újra a linket az e-mailből, vagy kérj
            újat az „Elfelejtetted a jelszavad?” oldalon.
          </AuthAlert>
        </div>
      )}

      {done ? (
        <div className="space-y-4">
          <AuthAlert tone="success">
            Kész, az új jelszavad elmentve. Most már be tudsz lépni vele.
          </AuthAlert>
          <Button type="button" size="lg" className="w-full" onClick={() => router.replace('/login')}>
            Tovább a bejelentkezéshez
            <ArrowRight size={16} />
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <AuthIconField
            label="E-mail-cím"
            icon={Mail}
            error={errors.email?.message}
            inputProps={{
              type: 'email',
              placeholder: 'pl. anna@pelda.hu',
              autoComplete: 'email',
              autoCapitalize: 'none',
              autoCorrect: 'off',
              spellCheck: false,
              readOnly: emailFromLink.length > 0,
              ...register('email', {
                required: 'Add meg az e-mail-címedet.',
                pattern: { value: EMAIL_PATTERN, message: 'Ez nem tűnik érvényes e-mail-címnek.' },
              }),
            }}
          />
          <AuthPasswordField
            label="Új jelszó"
            info={HELP.auth.password}
            error={errors.password?.message}
            inputProps={{
              autoComplete: 'new-password',
              ...register('password', {
                required: 'Adj meg egy új jelszót.',
                minLength: {
                  value: MIN_PASSWORD_LENGTH,
                  message: `A jelszó legalább ${MIN_PASSWORD_LENGTH} karakter legyen.`,
                },
              }),
            }}
          />
          <AuthPasswordField
            label="Új jelszó megerősítése"
            info={HELP.auth.passwordConfirm}
            error={errors.passwordConfirmation?.message}
            inputProps={{
              autoComplete: 'new-password',
              ...register('passwordConfirmation', {
                required: 'Ismételd meg az új jelszót.',
                validate: (value) => value === getValues('password') || 'A két jelszó nem egyezik.',
              }),
            }}
          />
          <Button type="submit" disabled={isSubmitting || !token} size="lg" className="w-full">
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <>
                Új jelszó mentése
                <ArrowRight size={16} />
              </>
            )}
          </Button>
        </form>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-bold leading-snug text-[#5748D6] transition-colors hover:text-[#211D33]"
        >
          <ArrowLeft size={16} className="shrink-0" /> Bejelentkezés
        </Link>
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center px-2 text-[13px] font-bold leading-snug text-[#5748D6] transition-colors hover:text-[#211D33]"
        >
          Új visszaállító link kérése
        </Link>
      </div>
    </AuthShell>
  );
}
