'use client';

import { Key, Lock, Save, Trash2, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { DangerZonePanel } from '@/components/settings/blocks/danger-zone-panel';
import { PushNotificationsBlock } from '@/components/settings/profile/push-notifications-block';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import { SettingsSectionHeading } from '@/components/settings/blocks/settings-section-heading';
import { authClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';

interface SettingsProfileTabProps {
  openDeleteModal: () => void;
}

export function SettingsProfileTab({ openDeleteModal }: SettingsProfileTabProps) {
  const { user, updateUser, fetchMe } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const isAdmin = user?.role === 'admin';

  const [localProfile, setLocalProfile] = useState({ firstName: '', lastName: '' });
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isPasswordSaving, setIsPasswordSaving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setLocalProfile({ firstName: user.first_name || '', lastName: user.last_name || '' });
    }
  }, [user]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateUser({
        first_name: localProfile.firstName,
        last_name: localProfile.lastName,
      });
      addNotification('Profil sikeresen mentve!', 'success');
    } catch {
      addNotification('Sikertelen mentés.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      addNotification('A jelszónak legalább 8 karakterből kell állnia!', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      addNotification('A két jelszó nem egyezik meg!', 'error');
      return;
    }
    setIsPasswordSaving(true);
    try {
      const res = await authClient.changePassword({
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      await fetchMe({ force: true });
      setNewPassword('');
      setConfirmPassword('');
      addNotification('Jelszó sikeresen megváltoztatva!', 'success');
    } catch {
      addNotification('Nem sikerült megváltoztatni a jelszót.', 'error');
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
        description="A neved megjelenik a többi családtag felé. A felhasználónév itt nem módosítható."
        icon={User}
        toneClassName="bg-primary/10 text-primary"
        footer={
          <Button type="submit" form="profile-form" disabled={isSaving}>
            <Save size={13} />
            {isSaving ? 'Feldolgozás…' : 'Mentés'}
          </Button>
        }
      >
        <form id="profile-form" onSubmit={handleProfileSave} className="flex flex-col gap-4">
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
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={user?.username || ''}
                readOnly
                aria-readonly="true"
                title="A felhasználónév itt nem módosítható"
                className="cursor-not-allowed border-dashed bg-muted pl-9 text-muted-foreground"
              />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Bejelentkezéshez használt azonosító — a többi családtag ezt látja a neved mellett.
            </p>
          </FormField>
        </form>
      </SettingsBlock>

      <SettingsBlock
        title="Biztonság"
        description="Frissítsd a jelszavadat. Minimum 8 karakter."
        icon={Key}
        toneClassName="bg-amber-500/15 text-amber-800 dark:text-amber-300"
        footer={
          <Button type="submit" form="password-form" disabled={isPasswordSaving}>
            <Key size={13} />
            {isPasswordSaving ? 'Feldolgozás…' : 'Jelszó frissítése'}
          </Button>
        }
      >
        <form id="password-form" onSubmit={handlePasswordSave} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Új jelszó">
              <Input
                type="password"
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Új jelszó megerősítése">
              <Input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </FormField>
          </div>
        </form>
      </SettingsBlock>

      <PushNotificationsBlock />

      {isAdmin && (
        <DangerZonePanel
          title="Háztartás és fiókok törlése"
          description="Véglegesen törli a teljes háztartást, az összes pénzügyi adatot és minden családtag fiókját. A művelet nem vonható vissza."
        >
          <ul className="text-sm text-foreground/80 space-y-1.5 mb-4 list-disc pl-5">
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
