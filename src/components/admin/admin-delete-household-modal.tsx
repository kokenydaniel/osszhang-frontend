'use client';

import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { Input } from '@/components/ui/input';
import type { AdminHousehold } from '@/types/admin';

type AdminDeleteHouseholdModalProps = {
  household: AdminHousehold | null;
  onClose: () => void;
  onConfirm: (confirmName: string) => Promise<boolean>;
  loading?: boolean;
};

export function AdminDeleteHouseholdModal({
  household,
  onClose,
  onConfirm,
  loading = false,
}: AdminDeleteHouseholdModalProps) {
  const [confirmName, setConfirmName] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);

  if (!household) return null;

  const householdName = household.name.trim();
  const canConfirm = confirmName.trim() === householdName && acknowledged && !loading;

  const handleClose = () => {
    if (loading) return;
    setConfirmName('');
    setAcknowledged(false);
    onClose();
  };

  const handleConfirm = async () => {
    if (!canConfirm) return;
    const ok = await onConfirm(confirmName.trim());
    if (ok) {
      setConfirmName('');
      setAcknowledged(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={handleClose}
      title="Háztartás törlése"
      description="A művelet végleges — minden tag fiókja és adata törlődik."
      icon={<TriangleAlert size={18} />}
      tone="danger"
      dismissible={!loading}
    >
      <div className="space-y-4">
        <div className="space-y-3">
          <p className="text-sm text-[#6E6A82] leading-relaxed">
            A <span className="font-bold text-[#211D33]">{householdName}</span> háztartás és{' '}
            {household.members_count} tag fiókja véglegesen törlődik, beleértve:
          </p>
          <ul className="text-sm font-medium text-[#211D33] space-y-2 pl-4 list-disc marker:text-destructive">
            <li>Költségvetés, tranzakciók, megtakarítások</li>
            <li>Rezsi, tartozások, vállalkozási rendelések</li>
            <li>Minden csatolt adat és beállítás</li>
          </ul>
        </div>

        <div className="rounded-[10px] border border-[#E6E3F2] bg-[#FDEBEC]/60 p-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-1 shrink-0 h-4 w-4 accent-[#B42332]"
            />
            <span className="text-sm text-[#6E6A82] leading-snug">
              Megértettem, hogy a törlés végleges és az adatok nem állíthatók helyre.
            </span>
          </label>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-[#211D33]">
            Gépeld be a háztartás nevét a megerősítéshez:
            <br />
            <span className="text-destructive font-bold tracking-tight select-none mt-1 inline-block">
              {householdName}
            </span>
          </label>
          <Input
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={householdName}
            className="border-destructive/30 focus-visible:ring-destructive/30"
            autoComplete="off"
            spellCheck="false"
          />
        </div>

        <ModalFormFooter
          onCancel={handleClose}
          cancelLabel="Mégsem"
          submitLabel="Háztartás törlése"
          loadingLabel="Törlés…"
          submitType="button"
          submitVariant="destructive"
          loading={loading}
          submitDisabled={!canConfirm}
          onSubmit={() => void handleConfirm()}
        />
      </div>
    </Modal>
  );
}
