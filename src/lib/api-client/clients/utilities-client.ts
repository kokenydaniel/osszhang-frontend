import type { ApiClient } from '../api-client';
import { StatusCodes, SingleEntityResponse, EmptyResponse, isSingleEntityApiResponse } from '../response';
import type { RequestOptions } from '../response';
import type { UtilitiesIndexResponse, UtilityBill, UtilitySettlement } from '@/types';
import type { RawUtilityBill } from '@/types/utilities';
import {
  normalizePartnerSharePercent,
  normalizeUtilityBill,
  normalizeUtilityPayer,
  normalizeUtilitySplitRule,
} from '@/calculations/utilities';
import {
  normalizePrivateOwnerParticipant,
  normalizeSplitParticipants,
} from '@/calculations/utility-split';

/**
 * Bills cross the API boundary here, so this is where stored legacy
 * payer/split values become generic ones on read — and where outgoing
 * payloads are pinned to the generic values on write.
 */
function normalizeBills<T extends { bills?: UtilityBill[] }>(body: T): T {
  if (!Array.isArray(body.bills)) return body;
  return { ...body, bills: body.bills.map((bill) => normalizeUtilityBill(bill as RawUtilityBill)) };
}

function normalizeBillPayload<T extends Partial<Omit<UtilityBill, 'id'>>>(data: T): T {
  const payload: Record<string, unknown> = { ...data };
  if ('paidBy' in payload) payload.paidBy = normalizeUtilityPayer(payload.paidBy);
  if ('splitRule' in payload) payload.splitRule = normalizeUtilitySplitRule(payload.splitRule);
  if ('partnerSharePercent' in payload) {
    payload.partnerSharePercent = normalizePartnerSharePercent(payload.partnerSharePercent);
  }
  if ('paidByUserId' in payload) {
    const payerId = payload.paidByUserId == null ? null : Number(payload.paidByUserId);
    payload.paidByUserId =
      payerId !== null && Number.isFinite(payerId) && payerId > 0 ? payerId : null;
  }
  if ('splitParticipants' in payload) {
    // Explicit null resets the bill to the household default split.
    payload.splitParticipants =
      payload.splitParticipants == null
        ? null
        : normalizeSplitParticipants(payload.splitParticipants);
  }
  if ('privateOwnerUserId' in payload) {
    const ownerId = payload.privateOwnerUserId == null ? null : Number(payload.privateOwnerUserId);
    payload.privateOwnerUserId =
      ownerId !== null && Number.isFinite(ownerId) && ownerId > 0 ? ownerId : null;
  }
  if ('privateOwnerParticipant' in payload) {
    payload.privateOwnerParticipant = normalizePrivateOwnerParticipant(
      payload.privateOwnerParticipant,
    );
    // Person and group bearer are mutually exclusive.
    if (payload.privateOwnerParticipant) payload.privateOwnerUserId = null;
  }
  return payload as T;
}

export class UtilitiesClient {
  constructor(protected apiClient: ApiClient, protected baseEndpoint = 'utilities') {}

  async getAll(options?: RequestOptions): SingleEntityResponse<UtilitiesIndexResponse> {
    try {
      const [status, response] = await this.apiClient.getJson(this.baseEndpoint, options);
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<UtilitiesIndexResponse>(response, ['bills'])) {
        return this.apiClient.response(status, normalizeBills(response));
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async create(data: Omit<UtilityBill, 'id'>): SingleEntityResponse<UtilityBill> {
    try {
      const [status, response] = await this.apiClient.postJson(
        this.baseEndpoint,
        normalizeBillPayload(data),
      );
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && isSingleEntityApiResponse<UtilityBill>(response, ['id'])) {
        return this.apiClient.response(
          status as StatusCodes.Http200 | StatusCodes.Http201,
          normalizeUtilityBill(response as RawUtilityBill),
        );
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async update(id: number, data: Partial<Omit<UtilityBill, 'id'>>): SingleEntityResponse<UtilityBill> {
    try {
      const [status, response] = await this.apiClient.putJson(
        `${this.baseEndpoint}/${id}`,
        normalizeBillPayload(data),
      );
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<UtilityBill>(response, ['id'])) {
        return this.apiClient.response(status, normalizeUtilityBill(response as RawUtilityBill));
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async delete(id: number): EmptyResponse {
    try {
      const [status] = await this.apiClient.deleteJson(`${this.baseEndpoint}/${id}`);
      if (status === StatusCodes.Http200 || status === StatusCodes.Http204) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http204, null);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async cloneMonth(month: number, year: number): SingleEntityResponse<{ message: string } & UtilitiesIndexResponse> {
    try {
      const [status, response] = await this.apiClient.postJson(`${this.baseEndpoint}/clone`, { month, year });
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<{ message: string } & UtilitiesIndexResponse>(response, ['message'])) {
        return this.apiClient.response(status, normalizeBills(response));
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async settleMonth(month: number, year: number): SingleEntityResponse<{ message: string; settlement: UtilitySettlement } & UtilitiesIndexResponse> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/settlement`,
        { month, year },
      );
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<{ message: string; settlement: UtilitySettlement } & UtilitiesIndexResponse>(response, ['message'])) {
        return this.apiClient.response(status, normalizeBills(response));
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async unsettleMonth(month: number, year: number): SingleEntityResponse<{ message: string; manual_balance?: number } & UtilitiesIndexResponse> {
    try {
      const [status, response] = await this.apiClient.deleteJson(
        `${this.baseEndpoint}/settlement`,
        undefined,
        { params: { month, year } },
      );
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<{ message: string; manual_balance?: number } & UtilitiesIndexResponse>(response, ['message'])) {
        return this.apiClient.response(status, normalizeBills(response));
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }
}
