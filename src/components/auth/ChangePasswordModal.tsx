'use client';

import { useState } from 'react';
import { authClient } from '@/lib/api-client';
import config from '@/config/config';
import { getPasswordChangeErrorMessage } from '@/helpers/api-error-message';
import { StatusCodes } from '@/types/api';

const MIN_PASSWORD_LENGTH = config.security.minPasswordLength;
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { Lock, ShieldAlert } from 'lucide-react';

export function ChangePasswordModal() {
  const user = useAuthStore((s) => s.user);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const { addNotification } = useNotificationStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const open = Boolean(user?.must_change_password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!currentPassword) {
      setError('Add meg az ideiglenes jelszót, amivel beléptél.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.`);
      return;
    }
    if (password !== passwordConfirmation) {
      setError('A két új jelszó nem egyezik.');
      return;
    }

    setLoading(true);
    try {
      const res = await authClient.changePassword({
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
      });
      if (res[0] !== StatusCodes.Http200) {
        setError(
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
      setPassword('');
      setPasswordConfirmation('');
      addNotification('Jelszó frissítve — mostantól csak te férsz hozzá a fiókodhoz.', 'success');
    } catch {
      setError('Nem sikerült menteni a jelszót. Ellenőrizd a kapcsolatot, majd próbáld újra.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={() => {}}
      dismissible={false}
      title="Új jelszó szükséges"
      description="Az admin ideiglenes jelszót adott meg. Első belépéskor kötelező saját jelszót választanod."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-[10px] border border-[#E6E3F2] bg-[#EFEDFD]/60 px-3 py-2.5 text-sm text-[#211D33]">
          <ShieldAlert size={16} className="text-[#5748D6] shrink-0 mt-0.5" />
          <p>
            Belépési név: <span className="font-bold">{user?.username}</span>
          </p>
        </div>

        {error && (
          <p className="text-sm text-destructive rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2">
            {error}
          </p>
        )}

        <div className="space-y-1.5">
          <FieldLabel>Ideiglenes jelszó (amivel beléptél)</FieldLabel>
          <div className="relative">
            <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="password"
              className="pl-8"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <FieldLabel>{`Új jelszó (legalább ${MIN_PASSWORD_LENGTH} karakter)`}</FieldLabel>
          <div className="relative">
            <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="password"
              className="pl-8"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <FieldLabel>Jelszó megerősítése</FieldLabel>
          <div className="relative">
            <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="password"
              className="pl-8"
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
            />
          </div>
        </div>

        <Button type="submit" className="w-full" loading={loading} disabled={loading}>
          Jelszó mentése
        </Button>
      </form>
    </Modal>
  );
}
