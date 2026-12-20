'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/design';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { utilitiesClient } from '@/lib/api-client';
import { utilitiesCalculations } from '@/calculations/utilities';
import {
  billSharePercents,
  canonicalParticipant,
  canonicalParticipants,
  deriveLegacyPartner,
  equalSplit,
  isGroupParticipant,
  participantForUser,
  participantKey,
  participantMemberIds,
  participantName,
  participantsEqual,
  type ParticipantKey,
  type SplitParticipant,
} from '@/calculations/utility-split';
import { useAuthStore } from '@/stores/useAuthStore';
import { today } from '@/utils/dates';
import { formatDisplayName } from '@/utils/person-name';
import { StatusCodes } from '@/types/api';
import type { UtilityBill, UtilitySplitRule } from '@/types';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { SplitParticipantsEditor } from '../split-participants-editor';
import { RotateCcw, Users, User } from 'lucide-react';

interface BillFormValues {
  type: string;
  total: number;
  dueDate: string;
}

type UtilitiesBillModalProps = {
  open: boolean;
  editingBill: UtilityBill | null;
  onClose: () => void;
  onSaved: (bill: UtilityBill) => void;
};

export function UtilitiesBillModal({ open, editingBill, onClose, onSaved }: UtilitiesBillModalProps) {
  const { addNotification } = useNotificationStore();
  const { user } = useAuthStore();
  const [saving, setSaving] = useState(false);

  const utilitySplitEnabled = user?.household?.utility_split_enabled ?? false;
  const utilityLabels = utilitiesCalculations.resolveSplitLabels(user);
  const splitCtx = useMemo(() => utilitiesCalculations.splitContextFor(user), [user]);
  const defaultParticipants = splitCtx.defaultParticipants;
  const members = useMemo(
    () =>
      (user?.household?.users ?? []).map((m) => ({
        id: Number(m.id),
        name: formatDisplayName(m.first_name, m.last_name) || 'Családtag',
        role: m.role,
      })),
    [user?.household?.users],
  );

  // Private-cost bearer choices are the settlement participants
  // (Settings list: persons and groups), so the bearer shown always
  // matches who appears in the settlement. Without a configured
  // list, every member as a standalone person.
  const bearerOptions = useMemo<SplitParticipant[]>(() => {
    if (defaultParticipants?.length) return defaultParticipants;
    return members.map((m) => ({ userId: m.id, percent: 0 }));
  }, [defaultParticipants, members]);
  const householdSideBearerKey =
    bearerOptions.find(
      (p) =>
        !participantMemberIds(p).includes(utilityLabels.partnerId ?? -1) &&
        participantMemberIds(p).every(
          (id) => members.find((m) => m.id === id)?.role !== 'partial',
        ),
    ) ?? bearerOptions[0];
  const resolveBearerKey = (key: ParticipantKey | null): ParticipantKey | null =>
    key != null && bearerOptions.some((p) => participantKey(p) === key)
      ? key
      : householdSideBearerKey
        ? participantKey(householdSideBearerKey)
        : null;
  // The participant a person settles as (their group, if any) — the
  // bearer a private bill of that person falls on.
  const bearerKeyForUser = (userId: number | null): ParticipantKey | null => {
    if (userId == null) return resolveBearerKey(null);
    const participant = participantForUser(bearerOptions, userId);
    return resolveBearerKey(participant ? participantKey(participant) : null);
  };

  const [mode, setMode] = useState<'shared' | 'private'>('shared');
  const [participants, setParticipants] = useState<SplitParticipant[]>([]);
  const [privateBearerKey, setPrivateBearerKey] = useState<ParticipantKey | null>(null);
  // A group snapshot recorded on the edited bill that is not in the
  // current default list stays selectable, so saving an unrelated
  // edit never changes who bears the bill.
  const [snapshotBearer, setSnapshotBearer] = useState<SplitParticipant | null>(null);
  // True only after "Vissza az alaparányra": the save then sends an
  // explicit null, resetting the bill to the household default.
  const [resetToDefault, setResetToDefault] = useState(false);

  const form = useForm<BillFormValues>({
    defaultValues: { type: '', total: 0, dueDate: today() },
  });
  const watchedTotal = form.watch('total');
  const totalAmount = Number.isFinite(watchedTotal) ? watchedTotal : 0;
  const isOverride =
    mode === 'shared' &&
    defaultParticipants != null &&
    !participantsEqual(participants, defaultParticipants);

  useEffect(() => {
    if (!open) return;
    form.reset({
      type: editingBill?.type ?? '',
      total: editingBill?.total ?? 0,
      dueDate: editingBill?.dueDate ?? today(),
    });
    setResetToDefault(false);
    if (editingBill && editingBill.splitRule !== 'shared') {
      setMode('private');
      if (editingBill.privateOwnerParticipant) {
        // A snapshot matching a configured group selects that group,
        // so the bearer shown is the settlement participant.
        const snapshot = canonicalParticipant(
          { ...editingBill.privateOwnerParticipant, percent: 100 },
          defaultParticipants,
        );
        setSnapshotBearer(snapshot);
        setPrivateBearerKey(participantKey(snapshot));
      } else {
        setSnapshotBearer(null);
        setPrivateBearerKey(
          bearerKeyForUser(
            editingBill.privateOwnerUserId ??
              (editingBill.splitRule === 'partner-private'
                ? utilityLabels.partnerId
                : user?.id != null
                  ? Number(user.id)
                  : null),
          ),
        );
      }
      setParticipants(
        defaultParticipants ?? equalSplit(members.slice(0, 2).map((m) => m.id)),
      );
    } else {
      setMode('shared');
      setSnapshotBearer(null);
      setPrivateBearerKey(bearerKeyForUser(user?.id != null ? Number(user.id) : null));
      if (editingBill?.splitParticipants?.length) {
        // Group members recorded separately before the group existed
        // open as their one group participant.
        setParticipants(
          canonicalParticipants(editingBill.splitParticipants, defaultParticipants),
        );
      } else if (editingBill) {
        // Legacy bill: its exact recorded ratio as participants, so
        // saving an unrelated edit never changes the split.
        const legacyShares = billSharePercents(editingBill, splitCtx);
        setParticipants(
          legacyShares.length > 0
            ? legacyShares
            : (defaultParticipants ?? equalSplit(members.slice(0, 2).map((m) => m.id))),
        );
      } else {
        setParticipants(
          defaultParticipants ?? equalSplit(members.slice(0, 2).map((m) => m.id)),
        );
      }
    }
    // Re-initialize only when the modal opens for a bill; the split
    // context is read as it stands at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingBill]);

  const bearerOptionsWithSnapshot =
    snapshotBearer &&
    !bearerOptions.some((p) => participantKey(p) === participantKey(snapshotBearer))
      ? [...bearerOptions, snapshotBearer]
      : bearerOptions;
  const selectedBearer =
    bearerOptionsWithSnapshot.find((p) => participantKey(p) === privateBearerKey) ?? null;

  const onSubmit = async (formData: BillFormValues) => {
    setSaving(true);
    const bearerIsPartner =
      selectedBearer != null &&
      !isGroupParticipant(selectedBearer) &&
      selectedBearer.userId === utilityLabels.partnerId;
    const splitRule: UtilitySplitRule =
      mode === 'shared' ? 'shared' : bearerIsPartner ? 'partner-private' : 'household-private';
    const derived = deriveLegacyPartner(
      mode === 'shared' ? participants : (defaultParticipants ?? participants),
      members,
      utilityLabels.partnerId,
    );
    const payload = utilitiesCalculations.buildBillFormPayload(
      {
        type: formData.type,
        total: String(formData.total),
        dueDate: formData.dueDate,
        splitRule,
        partnerSharePercent: derived.partnerSharePercent,
        splitParticipants:
          mode === 'shared' ? (resetToDefault ? null : participants) : null,
        privateOwnerUserId:
          mode === 'private' && selectedBearer && !isGroupParticipant(selectedBearer)
            ? selectedBearer.userId
            : null,
        privateOwnerParticipant:
          mode === 'private' && selectedBearer && isGroupParticipant(selectedBearer)
            ? {
                id: selectedBearer.id,
                name: selectedBearer.name,
                memberUserIds: [...selectedBearer.memberUserIds],
              }
            : null,
      },
      utilitySplitEnabled,
      editingBill,
    );

    try {
      if (editingBill) {
        const res = await utilitiesClient.update(editingBill.id, payload as Parameters<typeof utilitiesClient.update>[1]);
        if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
        addNotification('Rezsi tétel frissítve.', 'success');
        onSaved(res[1]);
      } else {
        const res = await utilitiesClient.create(payload as Parameters<typeof utilitiesClient.create>[0]);
        if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
          throw new Error('API Error');
        }
        addNotification('Rezsi tétel rögzítve.', 'success');
        onSaved(res[1]);
      }
    } catch {
      addNotification('A mentés nem sikerült. Próbáld újra.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={editingBill ? 'Tétel szerkesztése' : 'Új rezsi tétel'}
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
        <FormField label="Típus">
          <Input
            placeholder="Pl. Villany, Gáz, Víz"
            aria-label="Típus"
            className="min-h-11"
            {...form.register('type', { required: true })}
          />
        </FormField>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <FormField label="Összeg (Ft)">
          <Input
            type="number"
            inputMode="decimal"
            placeholder="0"
            aria-label="Összeg forintban"
            className="min-h-11"
            {...form.register('total', { required: true, valueAsNumber: true })}
          />
        </FormField>

        <FormField label="Határidő">
          <Controller
            control={form.control}
            name="dueDate"
            rules={{ required: true }}
            render={({ field }) => (
              <DatePicker value={field.value} onChange={field.onChange} placeholder="Válassz határidőt" />
            )}
          />
        </FormField>
        </div>

        {utilitySplitEnabled ? (
          <>
            <FormField label="Megosztás módja">
              <NativeSelect
                className="min-h-11"
                aria-label="Megosztás módja"
                value={mode}
                onChange={(e) => setMode(e.target.value as 'shared' | 'private')}
              >
                <option value="shared">Közös költség, résztvevők arányában</option>
                <option value="private">Magánköltség, egyvalaki viseli</option>
              </NativeSelect>
            </FormField>

            {mode === 'shared' ? (
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-sm font-semibold text-[#13233B]">
                    <Users size={15} aria-hidden className="shrink-0 text-[#125E9F]" />
                    Kinek mekkora rész jut?
                  </span>
                  <span className="shrink-0 whitespace-nowrap">
                    {isOverride ? (
                      <StatusPill status="warning">Egyéni arány</StatusPill>
                    ) : (
                      <StatusPill status="info">Alapmegosztás</StatusPill>
                    )}
                  </span>
                </div>
                <SplitParticipantsEditor
                  participants={participants}
                  members={members}
                  totalAmount={totalAmount > 0 ? totalAmount : undefined}
                  minParticipants={1}
                  onChange={(next) => {
                    setResetToDefault(false);
                    setParticipants(next);
                  }}
                />
                {isOverride && defaultParticipants ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 self-start"
                    onClick={() => {
                      setParticipants(defaultParticipants);
                      setResetToDefault(true);
                    }}
                  >
                    <RotateCcw size={14} aria-hidden /> Vissza az alaparányra
                  </Button>
                ) : null}
                <p className="text-[13px] leading-snug text-[#5A6B84]">
                  {isOverride
                    ? 'Az egyéni arány csak erre a számlára vonatkozik.'
                    : 'Alaparány: Beállítások → Modulok → Rezsi. Itt csak erre a számlára térhetsz el.'}
                </p>
              </div>
            ) : (
              <FormField
                label="Ki viseli egyedül?"
                info="A teljes összeg azt a résztvevőt terheli, akit kiválasztasz. Ha más fizette ki, az elszámolásban tartozásként jelenik meg."
              >
                <NativeSelect
                  className="min-h-11"
                  aria-label="Magánköltség viselője"
                  value={privateBearerKey ?? ''}
                  onChange={(e) =>
                    setPrivateBearerKey(e.target.value ? e.target.value : null)
                  }
                >
                  {bearerOptionsWithSnapshot.map((participant) => (
                    <option key={participantKey(participant)} value={participantKey(participant)}>
                      {participantName(participant, members)}
                      {isGroupParticipant(participant)
                        ? ` (csoport: ${participant.memberUserIds
                            .map(
                              (id) =>
                                members.find((m) => m.id === id)?.name ?? 'Családtag',
                            )
                            .join(' + ')})`
                        : ' (személy)'}
                    </option>
                  ))}
                </NativeSelect>
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] leading-relaxed text-[#5A6B84]">
                  <User size={13} aria-hidden className="shrink-0" />
                  {selectedBearer && isGroupParticipant(selectedBearer)
                    ? `A teljes összeget a ${selectedBearer.name} csoport viseli együtt, a többi résztvevőnek nem jut belőle rész. A csoport tagjai között nincs külön elszámolás.`
                    : 'A teljes összeget ő viseli egyedül, a többieknek nem jut belőle rész. Csoport tagjának magánköltségét a csoportja viseli.'}
                </p>
              </FormField>
            )}
          </>
        ) : null}

        <ModalFormFooter
          onCancel={onClose}
          submitLabel={editingBill ? 'Mentés' : 'Rögzítés'}
          loading={saving}
        />
      </form>
    </Modal>
  );
}
