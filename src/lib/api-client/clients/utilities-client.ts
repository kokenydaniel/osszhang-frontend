import type { ApiClient } from '../api-client';
import { StatusCodes, SingleEntityResponse, EmptyResponse, isSingleEntityApiResponse } from '../response';
import type { RequestOptions } from '../response';
import type { UtilitiesIndexResponse, UtilityBill, UtilitySettlement } from '@/types';
import type {
  UtilityAgentOverview,
  UtilityAgentTask,
  UtilityDocumentExtraction,
  UtilityDocumentFields,
  UtilityDocumentLinkResult,
  UtilityDocumentUsage,
  UtilityDuplicateMergeResult,
  UtilityService,
  UtilityServicePayload,
  MonthlyWeather,
  WeatherLocationResult,
} from '@/types/utilities';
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
  for (const key of [
    'serviceId', 'meterId', 'consumptionQuantity', 'advanceQuantity', 'importQuantity', 'exportQuantity',
    'productionQuantity', 'selfConsumptionQuantity', 'advanceAmount', 'baseFee',
    'discountedLimit', 'discountedQuantity', 'discountedUnitPrice', 'overLimitQuantity',
    'overLimitUnitPrice', 'documentExtractionId',
  ]) {
    if (key in payload) {
      const value = payload[key] == null || payload[key] === '' ? null : Number(payload[key]);
      payload[key] = value !== null && Number.isFinite(value) ? value : null;
    }
  }
  return payload as T;
}

function asArray<T>(response: object | null, key: string): T[] | null {
  if (!response || typeof response !== 'object') return null;
  const record = response as Record<string, unknown>;
  if (Array.isArray(record[key])) return record[key] as T[];
  if (Array.isArray(response)) return response as T[];
  const data = record.data;
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>)[key])) {
    return (data as Record<string, unknown>)[key] as T[];
  }
  return null;
}

function unwrap<T>(response: object | null): T | null {
  if (!response || typeof response !== 'object') return null;
  const record = response as Record<string, unknown>;
  if (record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
    return record.data as T;
  }
  return response as T;
}

/** Hungarian merge/undo error from an API body, validation errors included. */
export function mergeErrorMessage(response: unknown, fallback = 'Az egyesítés nem sikerült. Mindkét tétel megmaradt.'): string {
  const body = (response ?? {}) as {
    message?: unknown;
    errors?: Record<string, unknown>;
  };
  if (typeof body.message === 'string' && body.message.trim() !== '') {
    return body.message;
  }
  for (const value of Object.values(body.errors ?? {})) {
    if (Array.isArray(value) && typeof value[0] === 'string' && value[0].trim() !== '') {
      return value[0];
    }
    if (typeof value === 'string' && value.trim() !== '') return value;
  }
  return fallback;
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

  async getServices(options?: RequestOptions): SingleEntityResponse<{ services: UtilityService[] }> {
    try {
      const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/services`, options);
      const services = asArray<UtilityService>(response, 'services');
      if (status === StatusCodes.Http200 && services) {
        return this.apiClient.response(status, {
          services: services.map((service) => ({
            ...service,
            meterIds: service.meterIds ?? [],
            billIds: service.billIds ?? [],
          })),
        });
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async createService(data: UtilityServicePayload): SingleEntityResponse<UtilityService> {
    try {
      const [status, response] = await this.apiClient.postJson(`${this.baseEndpoint}/services`, data);
      const service = unwrap<UtilityService>(response);
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && service?.id) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http201, service);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async updateService(id: number, data: Partial<UtilityServicePayload>): SingleEntityResponse<UtilityService> {
    try {
      const [status, response] = await this.apiClient.putJson(`${this.baseEndpoint}/services/${id}`, data);
      const service = unwrap<UtilityService>(response);
      if (status === StatusCodes.Http200 && service?.id) {
        return this.apiClient.response(status, service);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async deleteService(id: number): EmptyResponse {
    try {
      const [status] = await this.apiClient.deleteJson(`${this.baseEndpoint}/services/${id}`);
      if (status === StatusCodes.Http200 || status === StatusCodes.Http204) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http204, null);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async getMonthlyWeather(meterId: number, year: number): SingleEntityResponse<MonthlyWeather> {
    try {
      const [status, response] = await this.apiClient.getJson(
        `${this.baseEndpoint}/weather/meters/${meterId}/monthly`,
        { params: { year } },
      );
      const weather = unwrap<MonthlyWeather>(response);
      if (status === StatusCodes.Http200 && weather && Array.isArray(weather.months)) {
        return this.apiClient.response(status, weather);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async searchWeatherLocations(query: string): SingleEntityResponse<{ locations: WeatherLocationResult[] }> {
    try {
      const [status, response] = await this.apiClient.getJson(
        `${this.baseEndpoint}/weather/locations`,
        { params: { q: query } },
      );
      const locations = asArray<WeatherLocationResult>(response, 'data');
      if (status === StatusCodes.Http200 && locations) {
        return this.apiClient.response(status, { locations });
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async updateWeatherLocation(data: {
    propertyLabel: string;
    weatherLocationLabel: string | null;
    weatherLatitude: number | null;
    weatherLongitude: number | null;
  }): SingleEntityResponse<{
    propertyLabel: string;
    weatherLocationLabel: string | null;
    weatherLatitude: number | null;
    weatherLongitude: number | null;
  }> {
    try {
      const [status, response] = await this.apiClient.putJson(
        `${this.baseEndpoint}/weather/location`,
        data,
      );
      const saved = unwrap<{
        propertyLabel: string;
        weatherLocationLabel: string | null;
        weatherLatitude: number | null;
        weatherLongitude: number | null;
      }>(response);
      if (status === StatusCodes.Http200 && saved?.propertyLabel) {
        return this.apiClient.response(status, saved);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async getDocumentUsage(options?: RequestOptions): SingleEntityResponse<UtilityDocumentUsage> {
    try {
      const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/documents/usage`, options);
      const usage = unwrap<UtilityDocumentUsage>(response);
      if (status === StatusCodes.Http200 && usage && typeof usage.limit === 'number') {
        return this.apiClient.response(status, usage);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async extractDocument(
    file: File,
    context?: { serviceId?: number | null; meterId?: number | null },
  ): SingleEntityResponse<UtilityDocumentExtraction> {
    const detailed = await this.extractDocumentDetailed(file, context);
    return detailed.extraction
      ? this.apiClient.response(detailed.status as unknown as StatusCodes.Http200, detailed.extraction)
      : null;
  }

  async extractDocumentDetailed(
    file: File,
    context?: { serviceId?: number | null; meterId?: number | null },
  ): Promise<{
    status: number;
    extraction?: UtilityDocumentExtraction;
    message?: string;
    code?: string;
    usage?: UtilityDocumentUsage;
  }> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (context?.serviceId != null) formData.append('serviceId', String(context.serviceId));
      if (context?.meterId != null) formData.append('meterId', String(context.meterId));
      const [status, response] = await this.apiClient.postFormData(
        `${this.baseEndpoint}/documents/extract`,
        formData,
      );
      const body = (response ?? {}) as {
        message?: string;
        code?: string;
        usage?: UtilityDocumentUsage;
        errors?: Record<string, string[]>;
      };
      const extraction = unwrap<UtilityDocumentExtraction>(response);
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && extraction?.extractionId) {
        return { status: Number(status), extraction };
      }
      const validationMessage = body.errors
        ? Object.values(body.errors).flat().find(Boolean)
        : undefined;
      return {
        status: Number(status),
        message: validationMessage ?? body.message,
        code: body.code,
        usage: body.usage,
      };
    } catch {
      return { status: 0, message: 'Nem sikerült elérni a szervert. Ellenőrizd a kapcsolatot, majd próbáld újra.' };
    }
  }

  async attachDocument(
    extractionId: number,
    utilityId: number,
    options: {
      serviceId?: number | null;
      /** Explicit user choice: a meter id, or null for no meter. */
      meterId: number | null;
      fields?: UtilityDocumentFields;
    },
  ): SingleEntityResponse<{ attached: boolean }> {
    const detailed = await this.attachDocumentDetailed(extractionId, utilityId, options);
    return detailed.ok
      ? this.apiClient.response(StatusCodes.Http200, { attached: true })
      : null;
  }

  async attachDocumentDetailed(
    extractionId: number,
    utilityId: number,
    options: {
      serviceId?: number | null;
      /** Explicit user choice: a meter id, or null for no meter. */
      meterId: number | null;
      fields?: UtilityDocumentFields;
    },
  ): Promise<{ ok: boolean; message?: string; result?: UtilityDocumentLinkResult }> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/documents/${extractionId}/attach`,
        { utilityId, ...options, meterId: options.meterId },
      );
      if (status === StatusCodes.Http200 || status === StatusCodes.Http201) {
        const result = unwrap<UtilityDocumentLinkResult>(response) ?? undefined;
        if (result?.bill) result.bill = normalizeUtilityBill(result.bill as RawUtilityBill);
        return { ok: true, result };
      }
      const body = (response ?? {}) as { message?: string };
      return { ok: false, message: body.message };
    } catch {
      return { ok: false, message: 'Nem sikerült elérni a szervert a csatoláshoz.' };
    }
  }

  async undoDocumentLink(extractionId: number): Promise<{
    ok: boolean;
    message?: string;
    bill?: UtilityBill;
  }> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/documents/${extractionId}/undo-link`,
        {},
      );
      if (status === StatusCodes.Http200 || status === StatusCodes.Http201) {
        const result = unwrap<{ bill?: UtilityBill }>(response);
        return {
          ok: true,
          bill: result?.bill ? normalizeUtilityBill(result.bill as RawUtilityBill) : undefined,
        };
      }
      return { ok: false, message: mergeErrorMessage(response, 'A visszavonás nem sikerült.') };
    } catch {
      return { ok: false, message: 'Nem sikerült elérni a szervert a visszavonáshoz.' };
    }
  }

  /**
   * Merge a likely duplicate into the kept bill. Only ever called from
   * the explicit „Egyesítem, a másikat törlöm” confirmation; the
   * duplicate is deleted server-side and the merge can be undone via
   * undoDuplicateMerge with the returned mergeId.
   */
  async mergeDuplicate(
    keepId: number,
    duplicateId: number,
  ): Promise<
    | { ok: true; result: UtilityDuplicateMergeResult }
    | { ok: false; message?: string }
  > {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/${keepId}/merge-duplicate`,
        { duplicateId, confirm: true },
      );
      if (status === StatusCodes.Http200 || status === StatusCodes.Http201) {
        const result = unwrap<UtilityDuplicateMergeResult>(response);
        if (result?.bill?.id != null && result.mergeId != null) {
          return {
            ok: true,
            result: {
              ...result,
              bill: normalizeUtilityBill(result.bill as RawUtilityBill),
              duplicateId: result.duplicateId ?? duplicateId,
            },
          };
        }
        return { ok: false, message: 'Az egyesítés válasza hiányos volt. Ellenőrizd a tételeket, mielőtt újra próbálod.' };
      }
      return { ok: false, message: mergeErrorMessage(response) };
    } catch {
      return { ok: false, message: 'Nem sikerült elérni a szervert az egyesítéshez. Mindkét tétel megmaradt.' };
    }
  }

  /** Undo a duplicate merge: both bills come back as they were. */
  async undoDuplicateMerge(mergeId: number | string): Promise<{
    ok: boolean;
    message?: string;
    bill?: UtilityBill;
  }> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/merges/${mergeId}/undo`,
        {},
      );
      if (status === StatusCodes.Http200 || status === StatusCodes.Http201) {
        const result = unwrap<{ bill?: UtilityBill }>(response);
        return {
          ok: true,
          bill: result?.bill ? normalizeUtilityBill(result.bill as RawUtilityBill) : undefined,
        };
      }
      return { ok: false, message: mergeErrorMessage(response) };
    } catch {
      return { ok: false, message: 'Nem sikerült elérni a szervert a visszavonáshoz.' };
    }
  }

  async getAgentOverview(month: string, options?: RequestOptions): SingleEntityResponse<UtilityAgentOverview> {
    try {
      const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/agent/overview`, {
        ...options,
        params: { ...(options?.params ?? {}), month },
      });
      const overview = unwrap<UtilityAgentOverview>(response);
      if (status === StatusCodes.Http200 && overview && Array.isArray(overview.tasks)) {
        return this.apiClient.response(status, {
          ...overview,
          services: overview.services ?? [],
          tariffs: overview.tariffs ?? [],
        });
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async actOnAgentTask(
    id: number | string,
    action: 'approve' | 'dismiss' | 'undo' | 'snooze',
    until?: string,
  ): SingleEntityResponse<UtilityAgentTask> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/agent/tasks/${id}/${action}`,
        action === 'snooze' ? { until } : {},
      );
      if (status === StatusCodes.Http200 || status === StatusCodes.Http201) {
        const task = unwrap<UtilityAgentTask>(response);
        return this.apiClient.response(
          status as StatusCodes.Http200 | StatusCodes.Http201,
          task && task.id != null ? task : ({ id, type: '', title: '', status: action } as UtilityAgentTask),
        );
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }
}
