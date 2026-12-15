'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { ArrowLeft, KeyRound, Loader2, Mail, MailWarning, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import type { ForgotPasswordResult } from '@/types';
import { authFormErrorMessage } from '@/helpers/auth-form-error';
import {
  AuthAlert,
  AuthIconField,
  AuthShell,
  EMAIL_PATTERN,
} from '@/components/auth/auth-shell';

interface ForgotPasswordFormValues {
  email: string;
}

export function ForgotPasswordPage() {
  const [error, setError] = useState('');
  const [result, setResult] = useState<ForgotPasswordResult | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({ defaultValues: { email: '' } });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setError('');
    setResult(null);
    try {
      const [status, body] = await authClient.forgotPassword({
        email: values.email.trim().toLowerCase(),
      });
      if (status !== StatusCodes.Http200 || !body) {
        setError(
          authFormErrorMessage(status, body, 'Nem sikerült elküldeni a kérést. Próbáld újra később.'),
        );
        return;
      }
      const entity = ((body as { data?: unknown }).data ?? body) as Partial<ForgotPasswordResult>;
      setResult({
        message: typeof entity.message === 'string' ? entity.message : '',
        mail_configured: entity.mail_configured === true,
      });
    } catch {
      setError('Nem érjük el a szervert. Ellenőrizd a kapcsolatot, majd próbáld újra.');
    }
  };

  return (
    <AuthShell
      badgeIcon={KeyRound}
      badgeLabel="Elfelejtett jelszó"
      title="Új jelszót kérsz?"
      subtitle="Add meg a fiókod e-mail-címét, és küldünk egy linket, amivel új jelszót állíthatsz be."
    >
      {error && (
        <div className="mb-5">
          <AuthAlert tone="error">{error}</AuthAlert>
        </div>
      )}

      {result?.mail_configured && (
        <div className="mb-5">
          <AuthAlert tone="success">
            {result.message ||
              'Ha tartozik fiók ehhez az e-mail-címhez, elküldtük a jelszó-visszaállító linket. Nézd meg a postaládádat, a spam mappát is.'}
          </AuthAlert>
        </div>
      )}

      {result && !result.mail_configured && (
        <div className="mb-5 flex items-start gap-3 rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] p-4">
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-white text-[#9A5F04]">
            <MailWarning size={18} strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold leading-snug text-[#211D33]">
              Most nem tudunk e-mailt küldeni
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">
              A szerveren jelenleg nincs beállítva az e-mail-küldés, ezért a
              jelszó-visszaállító link nem tud megérkezni. Kérd meg a háztartás
              tulajdonosát, hogy segítsen, vagy próbáld újra később.
            </p>
          </div>
        </div>
      )}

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
            ...register('email', {
              required: 'Add meg az e-mail-címedet.',
              pattern: { value: EMAIL_PATTERN, message: 'Ez nem tűnik érvényes e-mail-címnek.' },
            }),
          }}
        />
        <Button type="submit" disabled={isSubmitting} size="lg" className="w-full">
          {isSubmitting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <>
              <Send size={16} />
              Visszaállító link küldése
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
