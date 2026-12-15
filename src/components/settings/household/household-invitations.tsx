'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import {
  CalendarClock,
  Check,
  Copy,
  Eye,
  Link2,
  Loader2,
  Mail,
  MailWarning,
  PencilLine,
  ReceiptText,
  ShieldAlert,
  Trash2,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { FormChoiceCard } from '@/components/ui/FormChoiceCard';
import { StatusPill } from '@/components/design';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import { SettingsCollapsibleSection } from '@/components/settings/blocks/settings-collapsible-section';
import { householdClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import type { CreateInvitationResult, HouseholdInvitation, HouseholdUserRole, InviteRole } from '@/types';
import { HOUSEHOLD_ROLE_META, inviteRoleMeta } from '@/config/household-roles';
import { authFormErrorMessage } from '@/helpers/auth-form-error';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { formatDate } from '@/utils/dates';
import { EMAIL_PATTERN } from '@/components/auth/auth-shell';

const ROLE_ICONS: Record<HouseholdUserRole, LucideIcon> = {
  admin: ShieldAlert,
  editor: PencilLine,
  reader: Eye,
  partial: ReceiptText,
};

const ADD_MEMBER_ROLE_META = [
  HOUSEHOLD_ROLE_META.editor,
  HOUSEHOLD_ROLE_META.reader,
  HOUSEHOLD_ROLE_META.partial,
  HOUSEHOLD_ROLE_META.admin,
];

interface InviteFormValues {
  email: string;
}

function absoluteInviteUrl(inviteUrl: string): string {
  if (/^https?:\/\//i.test(inviteUrl)) return inviteUrl;
  if (typeof window === 'undefined') return inviteUrl;
  return `${window.location.origin}${inviteUrl.startsWith('/') ? '' : '/'}${inviteUrl}`;
}

function parseInvitations(body: object | null): HouseholdInvitation[] {
  if (!body || typeof body !== 'object') return [];
  const record = body as { invitations?: unknown; data?: unknown };
  const list = Array.isArray(record.invitations)
    ? record.invitations
    : Array.isArray(record.data)
      ? record.data
      : [];
  return list.filter(
    (item): item is HouseholdInvitation =>
      typeof item === 'object' && item !== null && 'id' in item && 'role' in item,
  );
}

/**
 * "Tag hozzáadása" block: one shared role selector for both ways in.
 * The invite link is primary; creating an account by hand (username +
 * temporary password, passed as children) is the collapsed alternative.
 * Owners cannot be invited by link, so the admin role only enables the
 * manual form. When the server has no mail configured the UI says so
 * honestly instead of pretending a letter was sent.
 */
export function HouseholdInvitations({
  role,
  onRoleChange,
  children,
}: {
  role: HouseholdUserRole;
  onRoleChange: (role: HouseholdUserRole) => void;
  /** Manual account-creation form, shown collapsed inside this block. */
  children?: ReactNode;
}) {
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const [pending, setPending] = useState<HouseholdInvitation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [created, setCreated] = useState<CreateInvitationResult | null>(null);
  const [createdForEmail, setCreatedForEmail] = useState('');
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteFormValues>({ defaultValues: { email: '' } });
  const inviteRole: InviteRole | null = role === 'admin' ? null : role;

  const loadPending = useCallback(async () => {
    try {
      const [status, body] = await householdClient.listInvitations();
      if (status !== StatusCodes.Http200) {
        setListError(
          authFormErrorMessage(status, body, 'A függő meghívók betöltése nem sikerült.'),
        );
        return;
      }
      setListError('');
      setPending(parseInvitations(body));
    } catch {
      setListError('A függő meghívók betöltése nem sikerült. Ellenőrizd a kapcsolatot.');
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [status, body] = await householdClient.listInvitations().catch(
        () => ['0', null] as [string, object | null],
      );
      if (cancelled) return;
      if (status !== StatusCodes.Http200) {
        setListError(
          status === '0'
            ? 'A függő meghívók betöltése nem sikerült. Ellenőrizd a kapcsolatot.'
            : authFormErrorMessage(status, body, 'A függő meghívók betöltése nem sikerült.'),
        );
      } else {
        setPending(parseInvitations(body));
      }
      setListLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (values: InviteFormValues) => {
    if (!inviteRole) return;
    const email = values.email.trim().toLowerCase();
    try {
      const [status, body] = await householdClient.createInvitation({
        ...(email ? { email } : {}),
        role: inviteRole,
      });
      const entity =
        body && typeof body === 'object'
          ? (((body as { data?: unknown }).data ?? body) as Partial<CreateInvitationResult>)
          : null;
      if (
        (status !== StatusCodes.Http200 && status !== StatusCodes.Http201) ||
        !entity?.invite_url ||
        !entity.invitation
      ) {
        addNotification(
          authFormErrorMessage(status, body, 'A meghívó létrehozása nem sikerült.'),
          'error',
        );
        return;
      }
      setCreated({
        invitation: entity.invitation,
        invite_url: absoluteInviteUrl(entity.invite_url),
        token: entity.token ?? '',
        mail_configured: entity.mail_configured === true,
      });
      setCreatedForEmail(email);
      setCopied(false);
      reset({ email: '' });
      addNotification('Meghívó létrehozva.', 'success');
      void loadPending();
    } catch {
      addNotification('A meghívó létrehozása nem sikerült. Ellenőrizd a kapcsolatot.', 'error');
    }
  };

  const copyInviteUrl = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.invite_url);
      setCopied(true);
      addNotification('Meghívó linkje másolva.', 'success');
    } catch {
      addNotification('A másolás nem sikerült — jelöld ki kézzel a linket.', 'error');
    }
  };

  const revokeInvitation = (invitation: HouseholdInvitation) => {
    requestDelete({
      title: 'Meghívó visszavonása',
      message: `Biztosan visszavonod ezt a meghívót (${inviteRoleMeta(invitation.role).label}${
        invitation.email ? `, ${invitation.email}` : ''
      })? A link ezután nem fog működni.`,
      confirmText: 'Visszavonás',
      onConfirm: async () => {
        setRevokingId(invitation.id);
        try {
          const [status, body] = await householdClient.deleteInvitation(invitation.id);
          if (status !== StatusCodes.Http200 && status !== StatusCodes.Http204) {
            addNotification(
              authFormErrorMessage(status, body, 'A meghívó visszavonása nem sikerült.'),
              'error',
            );
            return;
          }
          setPending((prev) => prev.filter((item) => item.id !== invitation.id));
          addNotification('Meghívó visszavonva.', 'success');
        } catch {
          addNotification('A meghívó visszavonása nem sikerült. Ellenőrizd a kapcsolatot.', 'error');
        } finally {
          setRevokingId(null);
        }
      },
    });
  };

  return (
    <>
      <SettingsBlock
        title="Tag hozzáadása"
        description="Először válaszd ki, mit láthat és mit szerkeszthet az új tag. Utána meghívó linkkel hívhatod meg, vagy kézzel is létrehozhatod a fiókját."
        icon={UserPlus}
        toneClassName="bg-[#EFEDFD] text-[#5748D6]"
        footer={
          <Button
            type="submit"
            form="household-invite-form"
            className="min-h-11 w-full sm:w-auto"
            disabled={isSubmitting || !inviteRole}
          >
            {isSubmitting ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
            {isSubmitting ? 'Létrehozás…' : 'Meghívó link készítése'}
          </Button>
        }
      >
        <form id="household-invite-form" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Az új tag szerepköre">
            {ADD_MEMBER_ROLE_META.map((meta) => (
              <FormChoiceCard
                key={meta.role}
                selected={role === meta.role}
                onSelect={() => onRoleChange(meta.role)}
                title={meta.label}
                description={meta.summary}
                example={meta.example}
                icon={ROLE_ICONS[meta.role]}
              />
            ))}
          </div>

          {!inviteRole ? (
            <p className="rounded-[8px] border border-[#E6E3F2] bg-[#FAF9FF] px-3 py-2.5 text-[13px] leading-relaxed text-[#211D33]">
              Tulajdonost meghívó linkkel nem lehet felvenni. Lent, a kézi
              fióklétrehozásnál tudsz tulajdonos fiókot létrehozni.
            </p>
          ) : null}

          <FormField
            label="E-mail-cím (nem kötelező)"
            hint="Ha megadod, a meghívó csak ezzel az e-mail-címmel fogadható el. Üresen hagyva bárki elfogadhatja, aki megkapja a linket."
          >
            <div className="relative">
              <Mail
                size={14}
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E6A82]"
              />
              <Input
                type="email"
                className="pl-9"
                placeholder="pl. anna@pelda.hu"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-invalid={errors.email ? true : undefined}
                {...register('email', {
                  validate: (value) =>
                    !value.trim() ||
                    EMAIL_PATTERN.test(value.trim()) ||
                    'Ez nem tűnik érvényes e-mail-címnek.',
                })}
              />
            </div>
            {errors.email?.message && (
              <p role="alert" className="text-[13px] font-medium leading-snug text-destructive">
                {errors.email.message}
              </p>
            )}
          </FormField>

          {created && (
            <div className="flex flex-col gap-3 rounded-[10px] border border-[#BFE6D2] bg-[#E7F6EE] p-4 max-sm:p-3">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold leading-snug text-[#177A4C] [overflow-wrap:anywhere]">
                <Check size={16} className="shrink-0" aria-hidden />
                Meghívó kész: {inviteRoleMeta(created.invitation.role).label}
                {createdForEmail ? ` (${createdForEmail})` : ''}
              </p>

              {createdForEmail && created.mail_configured && (
                <p className="text-[13px] leading-relaxed text-[#211D33]">
                  A meghívót e-mailben is elküldtük. A linket itt is kimásolhatod, ha biztosra
                  akarsz menni.
                </p>
              )}
              {createdForEmail && !created.mail_configured && (
                <p className="flex items-start gap-2 text-[13px] leading-relaxed text-[#211D33]">
                  <MailWarning size={16} className="mt-0.5 shrink-0 text-[#9A5F04]" aria-hidden />
                  <span className="min-w-0">
                    E-mailt nem tudtunk küldeni, mert a szerveren nincs beállítva az
                    e-mail-küldés. Másold ki a linket, és küldd el te az új tagnak.
                  </span>
                </p>
              )}
              {!createdForEmail && (
                <p className="text-[13px] leading-relaxed text-[#211D33]">
                  Másold ki a linket, és küldd el az új tagnak. Aki megnyitja, csatlakozhat a
                  háztartáshoz.
                </p>
              )}

              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <Input
                  readOnly
                  value={created.invite_url}
                  aria-label="Meghívó linkje"
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 bg-white"
                />
                <Button type="button" onClick={() => void copyInviteUrl()} className="shrink-0">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Másolva' : 'Link másolása'}
                </Button>
              </div>
              {created.invitation.expires_at && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium leading-snug text-[#6E6A82]">
                  <CalendarClock size={14} className="shrink-0" aria-hidden />
                  A link eddig érvényes: {formatDate(created.invitation.expires_at)}
                </p>
              )}
            </div>
          )}
        </form>
        <div className="mt-4 flex min-w-0 flex-col gap-3">
      <SettingsCollapsibleSection
        title="Függő meghívók"
        description={
          listLoading
            ? 'Betöltés…'
            : pending.length === 0
              ? 'Nincs függő meghívó.'
              : `${pending.length} meghívó vár elfogadásra.`
        }
      >
        {listError && (
          <p role="alert" className="rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm leading-relaxed text-destructive">
            {listError}
          </p>
        )}
        {!listLoading && !listError && pending.length === 0 && (
          <p className="text-sm leading-relaxed text-[#6E6A82]">
            Még nincs kiküldött meghívó. A fent készített linkek itt jelennek meg, amíg el nem
            fogadják vagy vissza nem vonod őket.
          </p>
        )}
        {pending.length > 0 && (
          <ul className="flex flex-col gap-2">
            {pending.map((invitation) => (
              <li
                key={invitation.id}
                className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold leading-snug text-[#211D33]">
                    {invitation.email ?? 'Linkes meghívó (e-mail nélkül)'}
                  </p>
                  <p className="mt-0.5 text-xs leading-snug text-[#6E6A82]">
                    {invitation.created_at ? `Készült: ${formatDate(invitation.created_at)}` : ''}
                    {invitation.created_at && invitation.expires_at ? ' · ' : ''}
                    {invitation.expires_at ? `Érvényes eddig: ${formatDate(invitation.expires_at)}` : ''}
                  </p>
                </div>
                <StatusPill status="primary" size="xs">
                  {inviteRoleMeta(invitation.role).label}
                </StatusPill>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 shrink-0 text-[#6E6A82] hover:text-destructive"
                  disabled={revokingId === invitation.id}
                  onClick={() => revokeInvitation(invitation)}
                  aria-label={`Meghívó visszavonása${invitation.email ? `: ${invitation.email}` : ''}`}
                >
                  {revokingId === invitation.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  Visszavonás
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCollapsibleSection>

          {children ? (
            <SettingsCollapsibleSection
              title="Fiók létrehozása kézzel"
              description="Felhasználónév és ideiglenes jelszó, ha nem meghívó linket küldesz."
            >
              {children}
            </SettingsCollapsibleSection>
          ) : null}
        </div>
      </SettingsBlock>

      <ConfirmDeleteModal />
    </>
  );
}
