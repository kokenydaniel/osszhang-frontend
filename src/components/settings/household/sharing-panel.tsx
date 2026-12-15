'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  Loader2,
  Lock,
  PiggyBank,
  RefreshCw,
  Save,
  Scale,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { FormChoiceCard } from '@/components/ui/FormChoiceCard';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { SettingsBlock } from '@/components/settings/blocks/settings-block';
import { SettingsCollapsibleSection } from '@/components/settings/blocks/settings-collapsible-section';
import { normalizeSettlements, sharingClient } from '@/lib/api-client';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';
import type {
  HouseholdSharing,
  SettlementBalance,
  SettlementHistoryEntry,
  SharingMember,
  SharingMode,
  SharingRule,
} from '@/types';
import {
  SHARING_MODE_OPTIONS,
  SHARING_RULE_OPTIONS,
  amountInputValue,
  buildSharingUpdate,
  isSharingRule,
  settlementBalanceLabel,
  sharingMembers,
  sharingModeLabel,
  sortSettlementBalances,
  totalSettlementAmount,
} from '@/calculations/sharing';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import {
  householdRoleLabel,
  isHouseholdReader,
  isPartialHouseholdUser,
} from '@/utils/household-role';
import { formatDisplayName } from '@/utils/person-name';

const MODE_ICONS: Record<SharingMode, LucideIcon> = {
  fully_shared: Users,
  separate: Wallet,
  partial: PiggyBank,
};

const FALLBACK_CATEGORIES = ['Fizetés', 'Élelmiszer', 'Rezsi'];

/**
 * "Kassza és elszámolás" panel in the household settings: how the pot is
 * shared (fully common / separate / partly common with a fixed
 * contribution), the per-member amounts and category rules behind it, and
 * who owes whom right now. Readers see everything but cannot change it;
 * partial participants never reach this panel (settings hides the tab),
 * and it renders nothing for them just in case.
 */
export function SharingPanel() {
  const user = useAuthStore((s) => s.user);
  const { addNotification } = useNotificationStore();
  const isReader = isHouseholdReader(user);
  const isPartial = isPartialHouseholdUser(user);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [mode, setMode] = useState<SharingMode>('fully_shared');
  const [members, setMembers] = useState<SharingMember[]>([]);
  const [categoryRules, setCategoryRules] = useState<Record<string, SharingRule>>({});
  const [savedCategoryNames, setSavedCategoryNames] = useState<string[]>([]);
  const [memberIncomes, setMemberIncomes] = useState<Record<string, string>>({});
  const [fixedContributions, setFixedContributions] = useState<Record<string, string>>({});
  const [balances, setBalances] = useState<SettlementBalance[]>([]);
  const [history, setHistory] = useState<SettlementHistoryEntry[]>([]);
  const [settlementsError, setSettlementsError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [pendingSettlement, setPendingSettlement] = useState<SettlementBalance | null>(null);
  const [isSettling, setIsSettling] = useState(false);

  const householdCategories = useMemo(() => {
    const categories = user?.household?.categories?.filter((c) => c.trim()) ?? [];
    return categories.length > 0 ? categories : FALLBACK_CATEGORIES;
  }, [user?.household?.categories]);

  // Categories that already have a saved rule stay visible even if they are
  // no longer in the household category list, so a save cannot drop them.
  const categories = useMemo(
    () => [...new Set([...householdCategories, ...savedCategoryNames])],
    [householdCategories, savedCategoryNames],
  );

  const fallbackMembers = useMemo<SharingMember[]>(
    () =>
      (user?.household?.users ?? []).map((member) => ({
        id: member.id,
        name: formatDisplayName(member.first_name, member.last_name),
        role: member.role,
      })),
    [user?.household?.users],
  );
  const effectiveMembers = members.length > 0 ? members : fallbackMembers;
  const potMembers = sharingMembers(effectiveMembers);

  const applySharing = useCallback((sharing: HouseholdSharing) => {
    setMode(sharing.mode);
    if (sharing.members.length > 0) setMembers(sharing.members);
    setCategoryRules(sharing.category_rules);
    setSavedCategoryNames(Object.keys(sharing.category_rules));
    setMemberIncomes(
      Object.fromEntries(
        Object.entries(sharing.member_incomes).map(([id, amount]) => [
          id,
          amountInputValue(amount),
        ]),
      ),
    );
    setFixedContributions(
      Object.fromEntries(
        Object.entries(sharing.fixed_contributions).map(([id, amount]) => [
          id,
          amountInputValue(amount),
        ]),
      ),
    );
  }, []);

  const loadSettlements = useCallback(async () => {
    const res = await sharingClient.getSettlements();
    if (!res || res[0] !== StatusCodes.Http200) {
      setSettlementsError('Az elszámolás betöltése nem sikerült.');
      return;
    }
    setSettlementsError('');
    setBalances(sortSettlementBalances(res[1].balances));
    setHistory(res[1].history);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    const [sharingRes] = await Promise.all([
      sharingClient.getSharing(),
      loadSettlements(),
    ]);
    if (!sharingRes || sharingRes[0] !== StatusCodes.Http200) {
      setLoadError('A kassza beállításainak betöltése nem sikerült.');
    } else {
      applySharing(sharingRes[1]);
    }
    setLoading(false);
  }, [applySharing, loadSettlements]);

  useEffect(() => {
    if (isPartial) return;
    let cancelled = false;
    void (async () => {
      const [sharingRes, settlementsRes] = await Promise.all([
        sharingClient.getSharing(),
        sharingClient.getSettlements(),
      ]);
      if (cancelled) return;
      if (!sharingRes || sharingRes[0] !== StatusCodes.Http200) {
        setLoadError('A kassza beállításainak betöltése nem sikerült.');
      } else {
        applySharing(sharingRes[1]);
      }
      if (!settlementsRes || settlementsRes[0] !== StatusCodes.Http200) {
        setSettlementsError('Az elszámolás betöltése nem sikerült.');
      } else {
        setBalances(sortSettlementBalances(settlementsRes[1].balances));
        setHistory(settlementsRes[1].history);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applySharing, isPartial]);

  if (isPartial) return null;

  const handleSave = async () => {
    if (isReader || isSaving) return;
    setIsSaving(true);
    try {
      const payload = buildSharingUpdate({
        mode,
        categories,
        categoryRules,
        members: effectiveMembers,
        memberIncomes,
        fixedContributions,
      });
      const res = await sharingClient.updateSharing(payload);
      if (!res || res[0] !== StatusCodes.Http200) {
        addNotification('A kassza beállításainak mentése nem sikerült.', 'error');
        return;
      }
      applySharing(res[1]);
      addNotification('Kassza beállításai mentve.', 'success');
      void loadSettlements();
    } finally {
      setIsSaving(false);
    }
  };

  const handleSettle = async () => {
    if (!pendingSettlement || isReader || isSettling) return;
    setIsSettling(true);
    try {
      const res = await sharingClient.createSettlement({
        fromUserId: pendingSettlement.from_user_id,
        toUserId: pendingSettlement.to_user_id,
        amount: pendingSettlement.amount,
      });
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        addNotification('A rendezés mentése nem sikerült.', 'error');
        return;
      }
      addNotification('Tartozás rendezve.', 'success');
      setPendingSettlement(null);
      // POST returns the fresh balances/history; fall back to a reload.
      const fresh = normalizeSettlements(res[1]);
      if (fresh) {
        setSettlementsError('');
        setBalances(sortSettlementBalances(fresh.balances));
        setHistory(fresh.history);
      } else {
        await loadSettlements();
      }
    } finally {
      setIsSettling(false);
    }
  };

  const totalDebt = totalSettlementAmount(balances);

  return (
    <>
      <SettingsBlock
        title="Kassza és elszámolás"
        description="Hogyan osztoztok a pénzen, és ki tartozik kinek. Teljesen közös kasszánál minden marad a régiben."
        icon={Scale}
        toneClassName="bg-[#EFEDFD] text-[#5748D6]"
      >
        {loading ? (
          <p className="flex min-h-11 items-center gap-2 text-sm text-[#6E6A82]">
            <Loader2 size={16} className="shrink-0 animate-spin" aria-hidden />
            Kassza beállítások betöltése…
          </p>
        ) : loadError ? (
          <div className="flex min-w-0 flex-col gap-3">
            <p
              role="alert"
              className="rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm leading-relaxed text-destructive"
            >
              {loadError} Ellenőrizd a kapcsolatot, majd próbáld újra.
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full sm:w-auto sm:self-start"
              onClick={() => void load()}
            >
              <RefreshCw size={14} aria-hidden /> Újrapróbálom
            </Button>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            {isReader ? (
              <p className="flex items-start gap-2 rounded-[8px] border border-[#E6E3F2] bg-[#F4F2FE] px-3 py-2.5 text-[13px] leading-relaxed text-[#211D33]">
                <Eye size={16} className="mt-0.5 shrink-0 text-[#5748D6]" aria-hidden />
                <span className="min-w-0">
                  Csak néző vagy: a kassza beállításait és az elszámolást megnézheted, de
                  módosítani nem tudod.
                </span>
              </p>
            ) : null}

            <div
              className="grid min-w-0 grid-cols-1 gap-2 lg:grid-cols-3"
              role="radiogroup"
              aria-label="Kassza típusa"
            >
              {SHARING_MODE_OPTIONS.map((option) => (
                <FormChoiceCard
                  key={option.mode}
                  selected={mode === option.mode}
                  disabled={isReader}
                  onSelect={() => setMode(option.mode)}
                  title={option.title}
                  description={option.description}
                  example={option.example}
                  icon={MODE_ICONS[option.mode]}
                  badge={option.mode === 'fully_shared' ? 'Alapértelmezett' : undefined}
                  className="min-h-11 p-3.5"
                />
              ))}
            </div>

            <p className="flex items-start gap-2 rounded-[8px] border border-[#E6E3F2] bg-[#FAF9FF] px-3 py-2.5 text-[13px] leading-relaxed text-[#211D33]">
              <Lock size={16} className="mt-0.5 shrink-0 text-[#5748D6]" aria-hidden />
              <span className="min-w-0">
                Privát kassza: a saját privát kasszáját mindenki csak maga látja — a
                tulajdonos és a szerkesztő sem látja a másikét.
              </span>
            </p>

            {mode === 'fully_shared' ? (
              <p className="text-sm leading-relaxed text-[#6E6A82]">
                Teljesen közös kasszánál nem kell tételenként választanod, ki fizette vagy
                ki viseli a kiadást — minden a közös pénzből megy, ahogy eddig.
              </p>
            ) : (
              <>
                <SettingsCollapsibleSection
                  title="Tagok összegei"
                  description={`${potMembers.length} tag · havi jövedelem és fix hozzájárulás`}
                >
                  <p className="text-[13px] leading-relaxed text-[#6E6A82]">
                    A jövedelem a jövedelemarányos megosztáshoz kell, a fix hozzájárulás a
                    részben közös kasszához és a fix arányú megosztáshoz. Üresen is
                    hagyhatod, ha nem használod.
                  </p>
                  {potMembers.length === 0 ? (
                    <p className="text-sm leading-relaxed text-[#6E6A82]">
                      Még nincs olyan tag, aki részt vesz a kasszában.
                    </p>
                  ) : (
                    <ul className="flex min-w-0 flex-col gap-4">
                      {potMembers.map((member) => {
                        const key = String(member.id);
                        return (
                          <li key={member.id} className="flex min-w-0 flex-col gap-2">
                            <p className="min-w-0 break-words text-sm font-bold leading-snug text-[#211D33]">
                              {member.name}
                              <span className="ml-2 text-xs font-medium text-[#6E6A82]">
                                {householdRoleLabel(member.role)}
                              </span>
                            </p>
                            <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                              <FormField label="Havi jövedelem (Ft)">
                                <Input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  step="any"
                                  placeholder="0"
                                  className="min-h-11"
                                  disabled={isReader}
                                  aria-label={`${member.name} havi jövedelme forintban`}
                                  value={memberIncomes[key] ?? ''}
                                  onChange={(e) =>
                                    setMemberIncomes((prev) => ({
                                      ...prev,
                                      [key]: e.target.value,
                                    }))
                                  }
                                />
                              </FormField>
                              <FormField label="Fix havi hozzájárulás (Ft)">
                                <Input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  step="any"
                                  placeholder="0"
                                  className="min-h-11"
                                  disabled={isReader}
                                  aria-label={`${member.name} fix havi hozzájárulása forintban`}
                                  value={fixedContributions[key] ?? ''}
                                  onChange={(e) =>
                                    setFixedContributions((prev) => ({
                                      ...prev,
                                      [key]: e.target.value,
                                    }))
                                  }
                                />
                              </FormField>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </SettingsCollapsibleSection>

                <SettingsCollapsibleSection
                  title="Kategóriák szabálya"
                  description={`${categories.length} kategória · ki viseli az adott kiadást`}
                >
                  <p className="text-[13px] leading-relaxed text-[#6E6A82]">
                    Ez az alapértelmezés kategóriánként. Egy-egy kiadásnál ettől el is
                    térhetsz a tétel rögzítésekor.
                  </p>
                  {categories.length === 0 ? (
                    <p className="text-sm leading-relaxed text-[#6E6A82]">
                      Még nincs kategória a háztartásban.
                    </p>
                  ) : (
                    <ul className="flex min-w-0 flex-col gap-3">
                      {categories.map((category) => (
                        <li
                          key={category}
                          className="grid min-w-0 grid-cols-1 items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,260px)] sm:gap-3"
                        >
                          <span className="min-w-0 break-words text-sm font-medium leading-snug text-[#211D33]">
                            {category}
                          </span>
                          <NativeSelect
                            className="min-h-11"
                            disabled={isReader}
                            aria-label={`${category} kategória szabálya`}
                            value={categoryRules[category] ?? 'equal'}
                            onChange={(e) => {
                              const rule = e.target.value;
                              if (!isSharingRule(rule)) return;
                              setCategoryRules((prev) => ({ ...prev, [category]: rule }));
                            }}
                          >
                            {SHARING_RULE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </NativeSelect>
                        </li>
                      ))}
                    </ul>
                  )}
                </SettingsCollapsibleSection>
              </>
            )}

            <div className="flex min-w-0 flex-col gap-2 border-t border-[#E6E3F2] pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="min-w-0 text-[13px] leading-relaxed text-[#6E6A82]">
                Jelenlegi beállítás: <strong className="text-[#211D33]">{sharingModeLabel(mode)}</strong>
              </p>
              <Button
                type="button"
                className="min-h-11 w-full shrink-0 sm:w-auto"
                disabled={isReader || isSaving}
                loading={isSaving}
                onClick={() => void handleSave()}
              >
                <Save size={14} aria-hidden />
                {isSaving ? 'Mentés…' : 'Mentés'}
              </Button>
            </div>

            <div className="flex min-w-0 flex-col gap-3 border-t border-[#E6E3F2] pt-4">
              <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h4 className="text-[15px] font-bold leading-tight text-[#211D33]">
                  Elszámolás
                </h4>
                {totalDebt > 0 ? (
                  <p className="text-[13px] font-medium text-[#6E6A82]">
                    Összesen rendezendő:{' '}
                    <span className="whitespace-nowrap font-bold text-[#211D33]">
                      {formatHUF(totalDebt)}
                    </span>
                  </p>
                ) : null}
              </div>

              {settlementsError ? (
                <div className="flex min-w-0 flex-col gap-2">
                  <p
                    role="alert"
                    className="rounded-[8px] border border-destructive/30 bg-[#FDEBEC]/60 px-3 py-2.5 text-sm leading-relaxed text-destructive"
                  >
                    {settlementsError}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full sm:w-auto sm:self-start"
                    onClick={() => void loadSettlements()}
                  >
                    <RefreshCw size={14} aria-hidden /> Újrapróbálom
                  </Button>
                </div>
              ) : balances.length === 0 ? (
                <p className="flex items-center gap-2 rounded-[8px] border border-[#BFE6D2] bg-[#E7F6EE] px-3 py-2.5 text-sm font-medium leading-relaxed text-[#177A4C]">
                  <Check size={16} className="shrink-0" aria-hidden />
                  Nincs rendezendő tartozás.
                </p>
              ) : (
                <ul className="flex min-w-0 flex-col gap-2">
                  {balances.map((balance) => (
                    <li
                      key={`${balance.from_user_id}-${balance.to_user_id}`}
                      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#E6E3F2] bg-[#FAF9FF] px-3 py-2.5"
                    >
                      <p className="min-w-0 flex-1 break-words text-sm font-bold leading-snug text-[#211D33]">
                        {settlementBalanceLabel(balance, formatHUF)}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        className="min-h-11 shrink-0"
                        disabled={isReader || isSettling}
                        aria-label={`${settlementBalanceLabel(balance, formatHUF)} — rendezve jelölése`}
                        onClick={() => setPendingSettlement(balance)}
                      >
                        <Check size={14} aria-hidden /> Rendezve
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              <SettingsCollapsibleSection
                title="Korábbi rendezések"
                description={
                  history.length === 0
                    ? 'Még nincs rendezett tartozás.'
                    : `${history.length} rendezett tartozás`
                }
              >
                {history.length === 0 ? (
                  <p className="text-sm leading-relaxed text-[#6E6A82]">
                    Amikor egy tartozást rendezettnek jelölsz, itt fog megjelenni.
                  </p>
                ) : (
                  <ul className="flex min-w-0 flex-col gap-2">
                    {history.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-[#E6E3F2] bg-white px-3 py-2.5"
                      >
                        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm leading-snug text-[#211D33]">
                          <span className="min-w-0 break-words font-bold">{entry.from_name}</span>
                          <ArrowRight size={14} className="shrink-0 text-[#6E6A82]" aria-hidden />
                          <span className="min-w-0 break-words font-bold">{entry.to_name}</span>
                          {entry.created_at ? (
                            <span className="text-xs text-[#6E6A82]">
                              {formatDate(entry.created_at)}
                            </span>
                          ) : null}
                          {entry.note ? (
                            <span className="min-w-0 break-words text-xs text-[#6E6A82]">
                              {entry.note}
                            </span>
                          ) : null}
                        </p>
                        <span className="whitespace-nowrap text-sm font-bold text-[#211D33]">
                          {formatHUF(entry.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </SettingsCollapsibleSection>
            </div>
          </div>
        )}
      </SettingsBlock>

      <ConfirmModal
        isOpen={pendingSettlement !== null}
        onClose={() => {
          if (!isSettling) setPendingSettlement(null);
        }}
        onConfirm={() => void handleSettle()}
        confirmLoading={isSettling}
        type="info"
        title="Tartozás rendezése"
        message={
          pendingSettlement
            ? `${settlementBalanceLabel(pendingSettlement, formatHUF)}. Biztosan rendeztétek ezt az összeget?`
            : ''
        }
        confirmText="Rendezve"
      />
    </>
  );
}
