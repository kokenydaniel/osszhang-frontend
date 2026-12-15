'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Eye,
  Home,
  Loader2,
  Mail,
  PencilLine,
  ReceiptText,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { authClient, getApiErrorMessage } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import type { InvitationPreview, InviteRole } from '@/types';
import { HELP } from '@/config/help';
import { inviteRoleMeta } from '@/config/household-roles';
import config from '@/config/config';
import { useAuthStore } from '@/stores/useAuthStore';
import { postLoginPath } from '@/utils/household-role';
import { formatDate } from '@/utils/dates';
import {
  AuthAlert,
  AuthFieldError,
  AuthIconField,
  AuthPasswordField,
  AuthShell,
  EMAIL_PATTERN,
} from '@/components/auth/auth-shell';

const MIN_PASSWORD_LENGTH = config.security.minPasswordLength;

const ROLE_ICONS: Record<InviteRole, LucideIcon> = {
  editor: PencilLine,
  reader: Eye,
  partial: ReceiptText,
};

interface InviteAcceptFormValues {
  lastName: string;
  firstName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
}

type PreviewState =
  | { kind: 'loading' }
  | { kind: 'invalid'; message: string }
  | { kind: 'ready'; preview: InvitationPreview };

export function InviteAcceptPage({ token }: { token: string }) {
  const router = useRouter();
  const { user, acceptInvitation } = useAuthStore();
  const [previewState, setPreviewState] = useState<PreviewState>({ kind: 'loading' });
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteAcceptFormValues>({
    defaultValues: { lastName: '', firstName: '', email: '', password: '', passwordConfirmation: '' },
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [status, body] = await authClient.getInvitation(token);
        if (cancelled) return;
        const entity =
          body && typeof body === 'object'
            ? (((body as { data?: unknown }).data ?? body) as Partial<InvitationPreview>)
            : null;
        if (status !== StatusCodes.Http200 || !entity?.household_name || !entity.role) {
          setPreviewState({
            kind: 'invalid',
            message:
              'Ez a meghívó nem található, lejárt, vagy már felhasználták. Kérd meg a háztartás tulajdonosát, hogy küldjön újat.',
          });
          return;
        }
        const preview: InvitationPreview = {
          household_name: entity.household_name,
          inviter_name: entity.inviter_name ?? '',
          email: entity.email ?? null,
          role: entity.role,
          permissions: entity.permissions ?? [],
          expires_at: entity.expires_at ?? null,
        };
        setPreviewState({ kind: 'ready', preview });
        if (preview.email) {
          reset({ lastName: '', firstName: '', email: preview.email, password: '', passwordConfirmation: '' });
        }
      } catch {
        if (!cancelled) {
          setPreviewState({
            kind: 'invalid',
            message: 'Nem érjük el a szervert. Ellenőrizd a kapcsolatot, majd nyisd meg újra a meghívó linkjét.',
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reset, token]);

  const onSubmit = async (values: InviteAcceptFormValues) => {
    setError('');
    try {
      const loggedIn = await acceptInvitation(token, {
        first_name: values.firstName.trim(),
        last_name: values.lastName.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        password_confirmation: values.passwordConfirmation,
      });
      router.replace(postLoginPath(loggedIn));
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          'A meghívó elfogadása nem sikerült. Lehet, hogy lejárt vagy már felhasználták.',
        ),
      );
    }
  };

  const preview = previewState.kind === 'ready' ? previewState.preview : null;
  const roleMeta = preview ? inviteRoleMeta(preview.role) : null;
  const RoleIcon = preview ? ROLE_ICONS[preview.role] : UserPlus;

  return (
    <AuthShell
      badgeIcon={UserPlus}
      badgeLabel="Meghívó"
      title={
        preview ? (
          <>
            Csatlakozz: <span className="text-[#6D5DF6]">{preview.household_name}</span>
          </>
        ) : (
          'Háztartási meghívó'
        )
      }
      subtitle={
        preview?.inviter_name
          ? `${preview.inviter_name} meghívott ebbe a háztartásba. Add meg az adataidat, és már bent is vagy.`
          : 'Add meg az adataidat, és már bent is vagy a háztartásban.'
      }
    >
      {previewState.kind === 'loading' && (
        <div className="flex min-h-11 items-center justify-center gap-2 text-sm text-[#6E6A82]" role="status">
          <Loader2 size={16} className="animate-spin" aria-hidden />
          Meghívó betöltése…
        </div>
      )}

      {previewState.kind === 'invalid' && (
        <div className="space-y-4">
          <AuthAlert tone="error">{previewState.message}</AuthAlert>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] font-bold leading-snug text-[#5748D6] transition-colors hover:text-[#211D33]"
          >
            <ArrowLeft size={16} className="shrink-0" /> Vissza a bejelentkezéshez
          </Link>
        </div>
      )}

      {preview && roleMeta && (
        <>
          {error && (
            <div className="mb-5">
              <AuthAlert tone="error">{error}</AuthAlert>
            </div>
          )}

          {user && (
            <div className="mb-5">
              <AuthAlert tone="info">
                Jelenleg be vagy jelentkezve. A meghívó elfogadásával új fiók jön létre, és azzal
                lépsz be.
              </AuthAlert>
            </div>
          )}

          <div className="mb-5 flex items-start gap-3 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] p-4">
            <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]">
              <RoleIcon size={18} strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold leading-snug text-[#211D33]">
                <Home size={14} className="shrink-0 text-[#5748D6]" aria-hidden />
                {preview.household_name}
                <span className="rounded-full bg-[#EFEDFD] px-[9px] py-[2px] text-xs font-bold leading-[18px] text-[#5748D6]">
                  {roleMeta.label}
                </span>
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#6E6A82]">{roleMeta.summary}</p>
              <p className="mt-1 text-xs italic leading-snug text-[#6E6A82]">
                Példa: {roleMeta.example}
              </p>
              {preview.expires_at && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium leading-snug text-[#6E6A82]">
                  <CalendarClock size={14} className="shrink-0" aria-hidden />
                  A meghívó eddig érvényes: {formatDate(preview.expires_at)}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
                readOnly: Boolean(preview.email),
                ...register('email', {
                  required: 'Add meg az e-mail-címedet.',
                  pattern: { value: EMAIL_PATTERN, message: 'Ez nem tűnik érvényes e-mail-címnek.' },
                }),
              }}
            />
            {preview.email && (
              <p className="-mt-2 text-xs leading-snug text-[#6E6A82]">
                A meghívó erre az e-mail-címre szól, ezért nem módosítható.
              </p>
            )}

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

            <Button type="submit" disabled={isSubmitting} size="lg" className="w-full">
              {isSubmitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <>
                  Csatlakozás a háztartáshoz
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
              <ArrowLeft size={16} className="shrink-0" /> Inkább bejelentkezem
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
