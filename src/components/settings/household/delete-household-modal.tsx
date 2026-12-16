'use client';

import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { Input } from '@/components/ui/input';
import { useAuthStore } from '@/stores/useAuthStore';
import { householdClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { LoadableStatus } from '@/utils/loadable-status';
import { resetSessionData } from '@/helpers/reset-session-data';
import { removeAuthToken } from '@/helpers/auth-token';
import { useNotificationStore } from '@/stores/useNotificationStore';

interface SettingsDeleteHouseholdModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsDeleteHouseholdModal({ isOpen, onClose }: SettingsDeleteHouseholdModalProps) {
  const { user } = useAuthStore();
  const { addNotification } = useNotificationStore();

  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [isDeletingHousehold, setIsDeletingHousehold] = useState(false);

  const householdDisplayName = user?.household?.name || '';
  const canConfirmDelete = deleteConfirmName.trim() === householdDisplayName.trim() && deleteAcknowledged && !isDeletingHousehold;

  const handleClose = () => {
    if (isDeletingHousehold) return;
    setDeleteConfirmName('');
    setDeleteAcknowledged(false);
    onClose();
  };

  const handleDeleteHousehold = async () => {
    if (!canConfirmDelete) return;
    setIsDeletingHousehold(true);
    try {
      const res = await householdClient.destroy(deleteConfirmName.trim());
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error('API Error');
      }
      removeAuthToken();
      resetSessionData();
      useAuthStore.setState({ user: null, authToken: null, status: LoadableStatus.Loaded });
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    } catch {
      addNotification('A törlés nem sikerült.', 'error');
      setIsDeletingHousehold(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Veszélyes művelet!"
      description="A háztartás törlése végleges és nem vonható vissza."
      icon={<TriangleAlert size={18} />}
      tone="danger"
      dismissible={!isDeletingHousehold}
    >
      <div className="space-y-4">
        <div className="space-y-3">
          <p className="text-sm text-[#5A6B84] leading-relaxed">
            Minden adat, ami ehhez a háztartáshoz tartozik, azonnal törlődik az adatbázisunkból, beleértve:
          </p>
          <ul className="text-sm font-medium text-[#13233B] space-y-2 pl-4 list-disc marker:text-destructive">
            <li>Minden bejegyzés, kiadás, bevétel, tranzakció</li>
            <li>Minden regisztrált családtag fiókja</li>
            <li>Rezsi számlák, megtakarítások, hitelek</li>
            <li>A vállalkozás rendelései</li>
          </ul>
        </div>

        <div className="rounded-[10px] border border-[#D9E2EF] bg-[#FDEBEC]/60 p-4">
          <label className="flex min-h-11 items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={deleteAcknowledged}
              onChange={(e) => setDeleteAcknowledged(e.target.checked)}
              className="shrink-0 h-5 w-5 accent-[#B42332]"
            />
            <span className="text-sm text-[#5A6B84] leading-snug">
              Megértettem, hogy a törlés végleges és az adatok nem állíthatók helyre.
            </span>
          </label>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-[#13233B]">
            Kérlek gépeld be a háztartás nevét a megerősítéshez:
            <br />
            <span className="text-destructive font-bold tracking-tight select-none mt-1 inline-block">
              {householdDisplayName}
            </span>
          </label>
          <Input
            value={deleteConfirmName}
            onChange={(e) => setDeleteConfirmName(e.target.value)}
            placeholder={householdDisplayName}
            className="border-destructive/30 focus-visible:ring-destructive/30"
            autoComplete="off"
            spellCheck="false"
          />
        </div>

        <ModalFormFooter
          onCancel={handleClose}
          cancelLabel="Mégsem, visszalépek"
          submitLabel="Igen, mindent törlök"
          loadingLabel="Törlés folyamatban…"
          submitType="button"
          submitVariant="destructive"
          loading={isDeletingHousehold}
          submitDisabled={!canConfirmDelete}
          onSubmit={() => void handleDeleteHousehold()}
        />
      </div>
    </Modal>
  );
}
