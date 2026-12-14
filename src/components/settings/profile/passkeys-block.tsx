'use client';

import { Fingerprint, Loader2, ScanFace, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  appLockEnabled,
  setAppLockEnabled,
  setPasskeyOnDevice,
} from '@/helpers/app-lock';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import {
  deletePasskey,
  listPasskeys,
  passkeyErrorMessage,
  usePasskeysSupported,
  platformAuthenticatorAvailable,
  registerPasskeyOnThisDevice,
  suggestedPasskeyName,
  type PasskeyInfo,
} from '@/helpers/passkeys';
import { useNotificationStore } from '@/stores/useNotificationStore';

/*
 * Face ID / passkey management (Settings -> Profile).
 *
 * Registration must start from this button tap (user gesture) or iOS
 * refuses the ceremony. The passkey lives in iCloud Keychain bound to
 * osszhang.vercel.app, so it also works in Safari and on the user's
 * other Apple devices; deleting it here only removes the server-side
 * credential (the iCloud entry can be removed in iOS Settings ->
 * Passwords). Password login always remains as fallback.
 */
export function PasskeysBlock() {
  const { addNotification } = useNotificationStore();
  const supported = usePasskeysSupported();
  const [platformAvailable, setPlatformAvailable] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [nameOverride, setNameOverride] = useState<string | null>(null);
  const name = nameOverride ?? suggestedPasskeyName();
  const [registering, setRegistering] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [lockEnabled, setLockEnabled] = useState(true);

  useEffect(() => {
    setLockEnabled(appLockEnabled());
  }, []);

  const load = useCallback(async () => {
    try {
      const list = await listPasskeys();
      setPasskeys(list);
      setPasskeyOnDevice(list.length > 0);
      setLoadError('');
    } catch {
      setLoadError('Nem sikerült betölteni a passkey-eket.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    await load();
  }, [load]);

  useEffect(() => {
    void platformAuthenticatorAvailable().then(setPlatformAvailable);
    // Initial data load for this settings block.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const handleRegister = async () => {
    setRegistering(true);
    try {
      await registerPasskeyOnThisDevice(name.trim() || suggestedPasskeyName());
      addNotification('Passkey regisztrálva ezen az eszközön!', 'success');
      await refresh();
    } catch (error) {
      addNotification(
        passkeyErrorMessage(error, 'A passkey regisztrációja nem sikerült.'),
        'error',
      );
    } finally {
      setRegistering(false);
    }
  };

  const handleDelete = async (passkey: PasskeyInfo) => {
    if (
      !window.confirm(
        `Biztosan törlöd a(z) „${passkey.name}” passkey-t? Utána ezzel az eszközzel csak jelszóval tudsz belépni, amíg újra nem regisztrálod.`,
      )
    ) {
      return;
    }
    setDeletingId(passkey.id);
    try {
      await deletePasskey(passkey.id);
      addNotification('Passkey törölve.', 'success');
      await refresh();
    } catch (error) {
      addNotification(passkeyErrorMessage(error, 'Nem sikerült törölni a passkey-t.'), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (value: string | null) =>
    value ? new Date(value).toLocaleDateString('hu-HU') : null;

  return (
    <SettingsBlock
      title="Face ID / passkey"
      description="Lépj be jelszó helyett Face ID-val, Touch ID-val vagy eszköz PIN-nel. A jelszavas belépés mindig megmarad tartaléknak."
      icon={ScanFace}
      toneClassName="bg-[#E7F6EE] text-[#177A4C]"
    >
      <div className="flex flex-col gap-4">
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-[#6E6A82]">
            <Loader2 size={14} className="animate-spin" /> Passkey-ek betöltése…
          </p>
        ) : loadError ? (
          <p className="text-sm text-[#6E6A82]">{loadError}</p>
        ) : passkeys.length === 0 ? (
          <p className="text-sm text-[#6E6A82]">
            Még nincs regisztrált passkey a fiókodhoz.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {passkeys.map((passkey) => (
              <li
                key={passkey.id}
                className="flex flex-wrap items-center gap-3 rounded-[10px] border border-[#E6E3F2] bg-white p-4"
              >
                <Fingerprint size={16} className="shrink-0 text-[#6E6A82]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#211D33]">{passkey.name}</p>
                  <p className="text-xs text-[#6E6A82]">
                    {passkey.authenticator ? `${passkey.authenticator} · ` : ''}
                    {formatDate(passkey.created_at)
                      ? `Regisztrálva: ${formatDate(passkey.created_at)}`
                      : ''}
                    {formatDate(passkey.last_used_at)
                      ? ` · Utolsó belépés: ${formatDate(passkey.last_used_at)}`
                      : ' · Még nem használtad belépésre'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deletingId === passkey.id}
                  onClick={() => void handleDelete(passkey)}
                  aria-label={`${passkey.name} passkey törlése`}
                >
                  {deletingId === passkey.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Trash2 size={14} />
                  )}
                  Törlés
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-start justify-between gap-4 rounded-[10px] border border-[#E6E3F2] bg-white p-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#211D33]">App-zár Face ID-val</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6E6A82]">
              {passkeys.length === 0
                ? 'Regisztrálj passkey-t ezen az eszközön, és az app minden megnyitáskor és háttérből visszatéréskor Face ID-t kér, mielőtt bármit megmutatna.'
                : 'Minden megnyitáskor és háttérből visszatéréskor Face ID-t kérünk, mielőtt a pénzügyi adatok látszanának. Így az sem nézhet bele, akinél épp a telefonod van. Jelszóval is feloldható.'}
            </p>
          </div>
          <Switch
            id="app-lock-toggle"
            aria-label="App-zár Face ID-val"
            checked={lockEnabled && passkeys.length > 0}
            disabled={passkeys.length === 0}
            onCheckedChange={(checked) => {
              setLockEnabled(checked);
              setAppLockEnabled(checked);
              addNotification(
                checked
                  ? 'App-zár bekapcsolva: mostantól Face ID kell minden megnyitáshoz.'
                  : 'App-zár kikapcsolva.',
                'success',
              );
            }}
          />
        </div>

        {supported === false ? (
          <p className="text-sm text-[#6E6A82]">
            Ez az eszköz vagy böngésző nem támogatja a passkey-t (iPhone-on iOS 16 vagy újabb
            kell hozzá). A jelszavas belépés továbbra is működik.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={name}
                onChange={(e) => setNameOverride(e.target.value)}
                placeholder="Eszköz neve, pl. iPhone"
                maxLength={64}
                aria-label="Passkey neve"
                className="sm:max-w-56"
              />
              <Button
                type="button"
                disabled={registering}
                onClick={() => void handleRegister()}
              >
                {registering ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ScanFace size={14} />
                )}
                {registering ? 'Várakozás Face ID-ra…' : 'Passkey regisztrálása ezen az eszközön'}
              </Button>
            </div>
            {supported && !platformAvailable && (
              <p className="text-xs text-[#6E6A82]">
                Ezen az eszközön nem érzékelünk Face ID-t / Touch ID-t; külső biztonsági kulcs
                vagy másik eszköz is használható lehet.
              </p>
            )}
            <p className="text-xs leading-relaxed text-[#6E6A82]">
              iPhone-on a passkey az iCloud Kulcskarikába kerül, így a Safariban és a többi Apple
              eszközödön is működik. Ha törlöd itt, a belépés azonnal megszűnik vele; az iCloudból
              a Beállítások → Jelszavak menüben távolíthatod el végleg.
            </p>
          </div>
        )}
      </div>
    </SettingsBlock>
  );
}
