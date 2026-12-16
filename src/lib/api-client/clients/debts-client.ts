import type { ApiClient } from '../api-client';
import { StatusCodes, SingleEntityResponse, CollectionResponse, EmptyResponse, isSingleEntityApiResponse, isCollectionApiResponse } from '../response';
import type { Debt } from '@/types';
import type {
  CreateDebtPaymentPayload,
  UpdateDebtPaymentPayload,
} from '@/types/debts';
import type { RequestOptions } from '../response';
import { getApiErrorMessage } from '@/helpers/api-error-message';

export type DebtPaymentError = {
  message: string;
};

/**
 * Tuple result like every other client, but payment failures keep their
 * status and the backend's message instead of collapsing into null: a
 * duplicate installment answers 409 and the form must show why, and a
 * 422 breakdown error must not look like a generic save failure.
 */
export type DebtPaymentResult =
  | readonly [StatusCodes.Http200 | StatusCodes.Http201, Debt]
  | readonly [string, DebtPaymentError];

function paymentFailure(
  status: string,
  response: object | null,
): DebtPaymentResult {
  return [
    status,
    {
      message: getApiErrorMessage(
        status,
        response,
        status === StatusCodes.Http409
          ? 'Erre a hónapra már van rögzített részlet.'
          : 'A befizetés mentése nem sikerült.',
      ),
    },
  ] as const;
}

export class DebtsClient {
  constructor(protected apiClient: ApiClient, protected baseEndpoint = 'debts') {}

  async getAll(walletId?: number | null, options?: RequestOptions): CollectionResponse<Debt> {
    try {
      const [status, response] = await this.apiClient.getJson(this.baseEndpoint, {
        ...options,
        params: {
          ...options?.params,
          ...(walletId ? { walletId } : {}),
        },
      });
      if (status === StatusCodes.Http200 && isCollectionApiResponse<Debt>(response, ['id'])) {
        return this.apiClient.response(status, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async create(data: Omit<Debt, 'id'>): SingleEntityResponse<Debt> {
    try {
      const [status, response] = await this.apiClient.postJson(this.baseEndpoint, data);
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && isSingleEntityApiResponse<Debt>(response, ['id'])) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http201, response);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async update(id: number, data: Partial<Omit<Debt, 'id'>>): SingleEntityResponse<Debt> {
    try {
      const [status, response] = await this.apiClient.putJson(`${this.baseEndpoint}/${id}`, data);
      if (status === StatusCodes.Http200 && isSingleEntityApiResponse<Debt>(response, ['id'])) {
        return this.apiClient.response(status, response);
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

  /** POST debts/{id}/payments — returns the whole updated Debt. */
  async createPayment(
    debtId: number,
    data: CreateDebtPaymentPayload,
  ): Promise<DebtPaymentResult> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/${debtId}/payments`,
        data,
      );
      if (
        (status === StatusCodes.Http200 || status === StatusCodes.Http201) &&
        isSingleEntityApiResponse<Debt>(response, ['id'])
      ) {
        return this.apiClient.response(
          status as StatusCodes.Http200 | StatusCodes.Http201,
          response,
        );
      }
      return paymentFailure(status, response);
    } catch (err) {
      console.log('err', err);
      return paymentFailure(StatusCodes.Http500, null);
    }
  }

  /** PATCH debts/{id}/payments/{paymentId} — returns the whole updated Debt. */
  async updatePayment(
    debtId: number,
    paymentId: string,
    data: UpdateDebtPaymentPayload,
  ): Promise<DebtPaymentResult> {
    try {
      const [status, response] = await this.apiClient.patchJson(
        `${this.baseEndpoint}/${debtId}/payments/${paymentId}`,
        data,
      );
      if (
        (status === StatusCodes.Http200 || status === StatusCodes.Http201) &&
        isSingleEntityApiResponse<Debt>(response, ['id'])
      ) {
        return this.apiClient.response(
          status as StatusCodes.Http200 | StatusCodes.Http201,
          response,
        );
      }
      return paymentFailure(status, response);
    } catch (err) {
      console.log('err', err);
      return paymentFailure(StatusCodes.Http500, null);
    }
  }

  /** POST debts/{id}/duplicate-warnings/dismiss — hides one reviewed warning. */
  async dismissDuplicateWarning(debtId: number, key: string): Promise<DebtPaymentResult> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/${debtId}/duplicate-warnings/dismiss`,
        { key },
      );
      if (
        (status === StatusCodes.Http200 || status === StatusCodes.Http201) &&
        isSingleEntityApiResponse<Debt>(response, ['id'])
      ) {
        return this.apiClient.response(
          status as StatusCodes.Http200 | StatusCodes.Http201,
          response,
        );
      }
      return paymentFailure(status, response);
    } catch (err) {
      console.log('err', err);
      return paymentFailure(StatusCodes.Http500, null);
    }
  }

  /** DELETE debts/{id}/payments/{paymentId} — returns the whole updated Debt. */
  async deletePayment(debtId: number, paymentId: string): Promise<DebtPaymentResult> {
    try {
      const [status, response] = await this.apiClient.deleteJson(
        `${this.baseEndpoint}/${debtId}/payments/${paymentId}`,
      );
      if (
        (status === StatusCodes.Http200 || status === StatusCodes.Http201) &&
        isSingleEntityApiResponse<Debt>(response, ['id'])
      ) {
        return this.apiClient.response(
          status as StatusCodes.Http200 | StatusCodes.Http201,
          response,
        );
      }
      return paymentFailure(status, response);
    } catch (err) {
      console.log('err', err);
      return paymentFailure(StatusCodes.Http500, null);
    }
  }
}

/** Narrow a payment result to the updated debt, or null on failure. */
export function debtFromPaymentResult(result: DebtPaymentResult): Debt | null {
  return result[0] === StatusCodes.Http200 || result[0] === StatusCodes.Http201
    ? (result[1] as Debt)
    : null;
}

export function paymentResultErrorMessage(result: DebtPaymentResult): string {
  return 'message' in result[1] && typeof result[1].message === 'string'
    ? result[1].message
    : 'A befizetés mentése nem sikerült.';
}
