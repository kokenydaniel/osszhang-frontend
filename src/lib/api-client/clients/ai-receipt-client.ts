import type { ApiClient } from '../api-client';
import { StatusCodes } from '../response';
import {
  aiReceiptErrorMessage,
  normalizeAiReceiptExtraction,
  normalizeAiReceiptUsage,
} from '@/helpers/ai-receipt';
import type {
  AiReceiptAttachResult,
  AiReceiptError,
  AiReceiptExtraction,
  AiReceiptUsage,
} from '@/types/ai-receipt';

/**
 * Tuple result like every other client, but failures keep their status
 * and Hungarian message: the receipt UI must tell apart "monthly limit
 * reached" (429, with usage), "AI not configured" (503) and a bad
 * image (422) instead of collapsing everything into null.
 */
export type AiReceiptResult<T> =
  | readonly [StatusCodes.Http200, T]
  | readonly [string, AiReceiptError];

export class AiReceiptClient {
  constructor(protected apiClient: ApiClient, protected baseEndpoint = 'ai/receipts') {}

  async getUsage(): Promise<AiReceiptResult<AiReceiptUsage>> {
    try {
      const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/usage`);
      if (status === StatusCodes.Http200) {
        const usage = normalizeAiReceiptUsage(response);
        if (usage) return this.apiClient.response(status, usage);
      }
      return [status, aiReceiptErrorMessage(status, response)] as const;
    } catch (err) {
      console.log('err', err);
      return ['500', aiReceiptErrorMessage('500', null)] as const;
    }
  }

  async extract(image: File): Promise<AiReceiptResult<AiReceiptExtraction>> {
    try {
      const form = new FormData();
      form.append('image', image);
      const [status, response] = await this.apiClient.postFormData(
        `${this.baseEndpoint}/extract`,
        form,
      );
      if (status === StatusCodes.Http200) {
        const extraction = normalizeAiReceiptExtraction(response);
        if (extraction) return this.apiClient.response(status, extraction);
      }
      return [status, aiReceiptErrorMessage(status, response)] as const;
    } catch (err) {
      console.log('err', err);
      return ['500', aiReceiptErrorMessage('500', null)] as const;
    }
  }

  async attach(
    receiptId: number,
    target: { transactionId: number } | { ledgerEntryId: number },
  ): Promise<AiReceiptResult<AiReceiptAttachResult>> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/${receiptId}/attach`,
        target,
      );
      if (
        status === StatusCodes.Http200 &&
        response !== null &&
        typeof response === 'object' &&
        'attachment' in response
      ) {
        return this.apiClient.response(status, response as AiReceiptAttachResult);
      }
      return [status, aiReceiptErrorMessage(status, response)] as const;
    } catch (err) {
      console.log('err', err);
      return ['500', aiReceiptErrorMessage('500', null)] as const;
    }
  }
}
