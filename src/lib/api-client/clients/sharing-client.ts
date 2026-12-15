import type { ApiClient } from '../api-client';
import { StatusCodes, SingleEntityResponse } from '../response';
import { isArray, isObject, unwrapApiEntity } from '../type-guards';
import { isSharingRule, normalizeSharingMode } from '@/calculations/sharing';
import type {
  HouseholdSharing,
  HouseholdSharingUpdate,
  SettlementBalance,
  SettlementCreate,
  SettlementHistoryEntry,
  SettlementsResponse,
  SharingMember,
  SharingRule,
} from '@/types';

function numberRecord(value: unknown): Record<string, number> {
  if (!isObject(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, amount] of Object.entries(value)) {
    const parsed = Number(amount);
    if (Number.isFinite(parsed)) out[key] = parsed;
  }
  return out;
}

function categoryRules(value: unknown): Record<string, SharingRule> {
  if (!isObject(value)) return {};
  const out: Record<string, SharingRule> = {};
  for (const [category, rule] of Object.entries(value)) {
    if (isSharingRule(rule)) out[category] = rule;
  }
  return out;
}

function sharingMembers(value: unknown): SharingMember[] {
  if (!isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isObject(item)) return [];
    const id = Number(item.id);
    if (!Number.isFinite(id)) return [];
    return [
      {
        id,
        name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Tag',
        role: typeof item.role === 'string' ? item.role : 'editor',
      },
    ];
  });
}

/**
 * Normalize a sharing body so the UI never has to guess at missing keys.
 * The backend returns the settings both top-level and under `sharing`
 * (members included); accept either, plus a `data` wrapper.
 */
export function normalizeHouseholdSharing(body: unknown): HouseholdSharing | null {
  const root = unwrapApiEntity<Record<string, unknown>>(body, []);
  if (!root) return null;
  const nested = isObject(root.sharing) ? root.sharing : null;
  const entity =
    typeof root.mode === 'string' ? root : nested && typeof nested.mode === 'string' ? nested : null;
  if (!entity) return null;
  return {
    mode: normalizeSharingMode(entity.mode),
    category_rules: categoryRules(entity.category_rules ?? root.category_rules ?? nested?.category_rules),
    member_incomes: numberRecord(entity.member_incomes ?? root.member_incomes ?? nested?.member_incomes),
    fixed_contributions: numberRecord(
      entity.fixed_contributions ?? root.fixed_contributions ?? nested?.fixed_contributions,
    ),
    members: sharingMembers(entity.members ?? root.members ?? nested?.members),
  };
}

function settlementBalances(value: unknown): SettlementBalance[] {
  if (!isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isObject(item)) return [];
    const fromUserId = Number(item.from_user_id);
    const toUserId = Number(item.to_user_id);
    const amount = Number(item.amount);
    if (!Number.isFinite(fromUserId) || !Number.isFinite(toUserId) || !Number.isFinite(amount)) {
      return [];
    }
    return [
      {
        from_user_id: fromUserId,
        from_name: typeof item.from_name === 'string' ? item.from_name : 'Tag',
        to_user_id: toUserId,
        to_name: typeof item.to_name === 'string' ? item.to_name : 'Tag',
        amount,
      },
    ];
  });
}

function settlementHistory(value: unknown): SettlementHistoryEntry[] {
  if (!isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isObject(item)) return [];
    const id = Number(item.id);
    const amount = Number(item.amount);
    if (!Number.isFinite(id) || !Number.isFinite(amount)) return [];
    return [
      {
        id,
        from_name: typeof item.from_name === 'string' ? item.from_name : 'Tag',
        to_name: typeof item.to_name === 'string' ? item.to_name : 'Tag',
        amount,
        note: typeof item.note === 'string' ? item.note : null,
        created_at: typeof item.created_at === 'string' ? item.created_at : '',
      },
    ];
  });
}

export function normalizeSettlements(body: unknown): SettlementsResponse | null {
  const entity = unwrapApiEntity<Record<string, unknown>>(body, ['balances']);
  if (!entity) return null;
  return {
    balances: settlementBalances(entity.balances),
    history: settlementHistory(entity.history),
  };
}

/**
 * Household pot sharing and member settlements.
 * Tuple API like the other clients: [status, body] or null on failure.
 */
export class SharingClient {
  constructor(protected apiClient: ApiClient) {}

  async getSharing(): SingleEntityResponse<HouseholdSharing> {
    try {
      const [status, response] = await this.apiClient.getJson('household/sharing');
      if (status === StatusCodes.Http200) {
        const sharing = normalizeHouseholdSharing(response);
        if (sharing) return this.apiClient.response(status, sharing);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async updateSharing(data: HouseholdSharingUpdate): SingleEntityResponse<HouseholdSharing> {
    try {
      const [status, response] = await this.apiClient.putJson('household/sharing', data);
      if (status !== StatusCodes.Http200) return null;
      // The PUT may echo the saved sharing or just confirm; either way the
      // caller re-reads state from what we return, so fall back to the sent
      // values (members unknown here, kept by the caller).
      const sharing = normalizeHouseholdSharing(response) ?? { ...data, members: [] };
      return this.apiClient.response(status, sharing);
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async getSettlements(): SingleEntityResponse<SettlementsResponse> {
    try {
      const [status, response] = await this.apiClient.getJson('settlements');
      if (status === StatusCodes.Http200) {
        const settlements = normalizeSettlements(response);
        if (settlements) return this.apiClient.response(status, settlements);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  /** Mark a balance as settled; raw tuple so the UI can show the error. */
  async createSettlement(
    data: SettlementCreate,
  ): Promise<[string, object | null] | null> {
    try {
      return await this.apiClient.postJson('settlements', data);
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }
}
