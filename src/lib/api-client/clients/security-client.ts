import type { ApiClient } from '../api-client';

/**
 * Household audit log (Settings -> Napló). Surfaces the raw [status, body]
 * tuple so the panel can tell "endpoint not deployed yet" (404) apart from
 * a real failure and say so honestly instead of showing an empty list.
 */
export class SecurityClient {
  constructor(protected apiClient: ApiClient) {}

  async listAuditLogs(): Promise<[string, object | null]> {
    return this.apiClient.getJson('audit-logs');
  }
}
