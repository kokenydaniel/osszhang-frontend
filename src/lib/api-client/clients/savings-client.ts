import type { ApiClient } from '../api-client';
import { StatusCodes, SingleEntityResponse, CollectionResponse, EmptyResponse, isSingleEntityApiResponse, isCollectionApiResponse } from '../response';
import type { LedgerEntry, SavingsAccount } from '@/types';
import type { TaxAdvantageKind } from '@/config/finance-insights';
import type { RequestOptions } from '../response';

/** Latest KSH headline inflation (backend caches the monthly STADAT table). */
export interface InflationRate {
  /** Reference month, YYYY-MM. */
  period: string;
  yearOverYearPercent: number;
  monthOverMonthPercent: number | null;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  /** True when KSH was unreachable and the last cached copy is served. */
  stale: boolean;
}

function parseInflation(response: unknown): InflationRate | null {
  if (typeof response !== 'object' || response === null) return null;
  const data = (response as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null) return null;
  const row = data as Record<string, unknown>;
  const yoy = Number(row.year_over_year_percent);
  const mom =
    row.month_over_month_percent === null || row.month_over_month_percent === undefined
      ? null
      : Number(row.month_over_month_percent);
  if (typeof row.period !== 'string' || !Number.isFinite(yoy)) return null;
  return {
    period: row.period,
    yearOverYearPercent: yoy,
    monthOverMonthPercent: mom !== null && Number.isFinite(mom) ? mom : null,
    source: typeof row.source === 'string' ? row.source : 'KSH',
    sourceUrl: typeof row.source_url === 'string' ? row.source_url : 'https://www.ksh.hu',
    fetchedAt: typeof row.fetched_at === 'string' ? row.fetched_at : '',
    stale: row.stale === true,
  };
}

export class SavingsClient {
  constructor(protected apiClient: ApiClient, protected baseEndpoint = 'savings') {}

  /** Null when KSH data is unavailable — the UI falls back to manual input. */
  async getInflation(): Promise<InflationRate | null> {
    try {
      const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/inflation`);
      if (status === StatusCodes.Http200) return parseInflation(response);
    } catch {
      return null;
    }
    return null;
  }

  async getAll(walletId?: number | null, options?: RequestOptions): CollectionResponse<SavingsAccount> {
    try {
      const [status, response] = await this.apiClient.getJson(this.baseEndpoint, {
        ...options,
        params: {
          ...options?.params,
          ...(walletId ? { walletId } : {}),
        },
      });
      if (status === StatusCodes.Http200 && isCollectionApiResponse<SavingsAccount>(response, ['id'])) {
        return this.apiClient.response(status, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async create(data: Record<string, unknown>): SingleEntityResponse<SavingsAccount> {
    try {
      const [status, response] = await this.apiClient.postJson(this.baseEndpoint, data);
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && isSingleEntityApiResponse<SavingsAccount>(response, ['id'])) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http201, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async update(id: number, data: Record<string, unknown>): SingleEntityResponse<SavingsAccount> {
    try {
      const [status, response] = await this.apiClient.putJson(`${this.baseEndpoint}/${id}`, data);
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<SavingsAccount>(response, ['id'])) {
        return this.apiClient.response(status, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  /** Tag (or untag, with null) an account as tax-advantaged savings. */
  async setTaxAdvantageType(
    id: number,
    taxAdvantageType: TaxAdvantageKind | null,
  ): SingleEntityResponse<SavingsAccount> {
    return this.update(id, { tax_advantage_type: taxAdvantageType });
  }

  async delete(id: number): EmptyResponse {
    try {
      const [status, response] = await this.apiClient.deleteJson(`${this.baseEndpoint}/${id}`);
      if (status === StatusCodes.Http200 || status === StatusCodes.Http204) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http204, null);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async addEntry(savingsId: number, entry: Omit<LedgerEntry, 'id'>): SingleEntityResponse<SavingsAccount> {
    try {
      const [status, response] = await this.apiClient.postJson(`${this.baseEndpoint}/${savingsId}/entries`, entry);
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && isSingleEntityApiResponse<SavingsAccount>(response, ['id'])) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http201, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async updateEntry(savingsId: number, entryId: number, entry: Partial<Omit<LedgerEntry, 'id'>>): SingleEntityResponse<SavingsAccount> {
    try {
      const [status, response] = await this.apiClient.putJson(`${this.baseEndpoint}/${savingsId}/entries/${entryId}`, entry);
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<SavingsAccount>(response, ['id'])) {
        return this.apiClient.response(status, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async deleteEntry(savingsId: number, entryId: number): SingleEntityResponse<SavingsAccount> {
    try {
      const [status, response] = await this.apiClient.deleteJson(`${this.baseEndpoint}/${savingsId}/entries/${entryId}`);
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<SavingsAccount>(response, ['id'])) {
        return this.apiClient.response(status, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }
}
