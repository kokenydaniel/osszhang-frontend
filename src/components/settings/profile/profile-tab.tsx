'use client';

import { Key, Lock, Mail, Save, Trash2, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { DangerZonePanel } from '@/components/settings/blocks/danger-zone-panel';
import { PushNotificationsBlock } from '@/components/settings/profile/push-notifications-block';
import { PasskeysBlock } from '@/components/settings/profile/passkeys-block';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import { SettingsSectionHeading } from '@/components/settings/blocks/settings-section-heading';
import { ApiClientError, authClient } from '@/lib/api-client';
import { authFormErrorMessage } from '@/helpers/auth-form-error';
import { EMAIL_PATTERN } from '@/components/auth/auth-shell';
import config from '@/config/config';
import { getPasswordChangeErrorMessage } from '@/helpers/api-error-message';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';

const MIN_PASSWORD_LENGTH = config.security.minPasswordLength;

interface SettingsProfileTabProps {
  openDeleteModal: () => void;
}

export function SettingsProfileTab({ openDeleteModal }: SettingsProfileTabProps) {
  const { user, updateUser, fetchMe } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const isAdmin = user?.role === 'admin';

  const [localProfile, setLocalProfile] = useState({ firstName: '', lastName: '' });
  const [email, setEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [profileError, setProfileError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isPasswordSaving, setIsPasswordSaving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setLocalProfile({ firstName: user.first_name || '', lastName: user.last_name || '' });
      setEmail(user.email || '');
    }
  }, [user]);

  const trimmedEmail = email.trim().toLowerCase();
  const emailChanged = trimmedEmail !== (user?.email || '').trim().toLowerCase();

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (emailChanged && trimmedEmail && !EMAIL_PATTERN.test(trimmedEmail)) {
      setProfileError('Ez nem tűnik érvényes e-mail-címnek.');
      return;
    }
    if (emailChanged && !emailCurrentPassword) {
      setProfileError('Az e-mail-cím módosításához add meg a jelenlegi jelszavadat.');
      return;
    }
    setIsSaving(true);
    try {
      await updateUser({
        first_name: localProfile.firstName,
        last_name: localProfile.lastName,
        ...(emailChanged
          ? { email: trimmedEmail, current_password: emailCurrentPassword }
          : {}),
      });
      setEmailCurrentPassword('');
      addNotification('Profil sikeresen mentve!', 'success');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setProfileError(
          authFormErrorMessage(
            err.status ?? 500,
            err.data && typeof err.data === 'object' ? err.data : null,
            'Sikertelen mentés.',
          ),
        );
      } else {
        setProfileError('Sikertelen mentés. Ellenőrizd a kapcsolatot, majd próbáld újra.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (!currentPassword) {
      setPasswordError('Add meg a jelenlegi jelszavadat.');
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(
        `Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.`,
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('A két új jelszó nem egyezik meg.');
      return;
    }
    setIsPasswordSaving(true);
    try {
      const res = await authClient.changePassword({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      if (res[0] !== StatusCodes.Http200) {
        setPasswordError(
          getPasswordChangeErrorMessage(
            res[0],
            res[1] && typeof res[1] === 'object' ? res[1] : null,
            MIN_PASSWORD_LENGTH,
          ),
        );
        return;
      }
      await fetchMe({ force: true });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addNotification('Jelszó sikeresen megváltoztatva!', 'success');
    } catch {
      setPasswordError('Nem sikerült megváltoztatni a jelszót. Ellenőrizd a kapcsolatot, majd próbáld újra.');
    } finally {
      setIsPasswordSaving(false);
    }
  };

  return (
    <>
      <SettingsSectionHeading
        title="Profilom"
        description="Személyes adataid és biztonsági beállítások."
      />

      <SettingsBlock
        title="Személyes adatok"
        description="A neved megjelenik a többi családtag felé. Az e-mail-címeddel tudsz belépni."
        icon={User}
        toneClassName="bg-[#E3EEF9] text-[#125E9F]"
        footer={
          <Button type="submit" form="profile-form" disabled={isSaving}>
            <Save size={13} />
            {isSaving ? 'Feldolgozás…' : 'Mentés'}
          </Button>
        }
      >
        <form id="profile-form" onSubmit={handleProfileSave} className="flex flex-col gap-4">
          {profileError && (
            <p
              role="alert"
              className="rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2 text-sm leading-relaxed text-destructive"
            >
              {profileError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Vezetéknév">
              <Input
                value={localProfile.lastName}
                onChange={(e) => setLocalProfile({ ...localProfile, lastName: e.target.value })}
              />
            </FormField>
            <FormField label="Keresztnév">
              <Input
                value={localProfile.firstName}
                onChange={(e) => setLocalProfile({ ...localProfile, firstName: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Felhasználónév (nem módosítható)">
            <div className="relative">
              <Lock
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5A6B84]"
                aria-hidden
              />
              <Input
                value={user?.username || ''}
                readOnly
                aria-readonly="true"
                title="A felhasználónév itt nem módosítható"
                className="cursor-not-allowed border-dashed bg-[#E3EEF9] pl-9 text-[#5A6B84]"
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A6B84]">
              Régi belépési azonosító — ezzel is be tudsz lépni.
            </p>
          </FormField>
          <FormField label="E-mail-cím">
            <div className="relative">
              <Mail
                size={14}
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#5A6B84]"
              />
              <Input
                type="email"
                className="pl-9"
                placeholder="pl. anna@pelda.hu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A6B84]">
              {user?.email
                ? 'Ezzel az e-mail-címmel is be tudsz lépni, és erre küldjük a jelszó-visszaállító linket.'
                : 'Még nincs e-mail-címed. Add meg, hogy e-maillel is be tudj lépni, és elfelejtett jelszónál visszaállító linket kaphass.'}
            </p>
          </FormField>
          {emailChanged && (
            <FormField label="Jelenlegi jelszó (az e-mail módosításához)">
              <Input
                type="password"
                placeholder="••••••••"
                value={emailCurrentPassword}
                onChange={(e) => setEmailCurrentPassword(e.target.value)}
                autoComplete="current-password"
              />
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A6B84]">
                Biztonságból kérjük: így csak te tudod megváltoztatni a belépési e-mail-címedet.
              </p>
            </FormField>
          )}
        </form>
      </SettingsBlock>

      <SettingsBlock
        title="Biztonság"
        description={`Frissítsd a jelszavadat. Az új jelszó legalább ${MIN_PASSWORD_LENGTH} karakter legyen.`}
        icon={Key}
        toneClassName="bg-[#FDF0DC] text-[#9A5F04]"
        footer={
          <Button type="submit" form="password-form" disabled={isPasswordSaving}>
            <Key size={13} />
            {isPasswordSaving ? 'Feldolgozás…' : 'Jelszó frissítése'}
          </Button>
        }
      >
        <form id="password-form" onSubmit={handlePasswordSave} className="flex flex-col gap-4">
          {passwordError && (
            <p
              role="alert"
              className="text-sm text-destructive rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2"
            >
              {passwordError}
            </p>
          )}
          <FormField label="Jelenlegi jelszó">
            <Input
              type="password"
              placeholder="••••••••"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label={`Új jelszó (legalább ${MIN_PASSWORD_LENGTH} karakter)`}>
              <Input
                type="password"
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
              />
            </FormField>
            <FormField label="Új jelszó megerősítése">
              <Input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                required
              />
            </FormField>
          </div>
        </form>
      </SettingsBlock>

      <PasskeysBlock />

      <PushNotificationsBlock />

      {isAdmin && (
        <DangerZonePanel
          title="Háztartás és fiókok törlése"
          description="Véglegesen törli a teljes háztartást, az összes pénzügyi adatot és minden családtag fiókját. A művelet nem vonható vissza."
        >
          <ul className="text-sm text-[#5A6B84] space-y-1.5 mb-4 list-disc pl-5">
            <li>Minden költségvetés, rezsi, tartozás, megtakarítás törlődik</li>
            <li>Minden családtag fiókja törlődik az adatbázisból</li>
            <li>Azonnal kijelentkeztet és a bejelentkezés oldalra irányít</li>
          </ul>
          <Button variant="destructive" className="min-h-11 w-full px-4 sm:w-auto" onClick={openDeleteModal}>
            <Trash2 size={13} /> Háztartás végleges törlése…
          </Button>
        </DangerZonePanel>
      )}
    </>
  );
}
