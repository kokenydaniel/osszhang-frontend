import type { ApiClient } from '../api-client';
import {
  StatusCodes,
  SingleEntityResponse,
  EmptyResponse,
  isMaintenanceModeResponse,
  type ApiClientResponse,
} from '../response';
import { isSingleEntityApiResponse, unwrapApiEntity } from '../type-guards';
import type { RawApiUser } from '@/types';

export class AuthClient {
  constructor(protected apiClient: ApiClient, protected baseEndpoint = '') {}

  async login(credentials: { username: string; password?: string }): SingleEntityResponse<{ access_token: string; token: string; user: RawApiUser }> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/login`,
        credentials,
        { silent: true },
      );
      if (isMaintenanceModeResponse(status, response)) {
        return this.apiClient.response(StatusCodes.Http503, response);
      }
      const entity = unwrapApiEntity<{ access_token: string; token: string; user: RawApiUser }>(
        response,
        ['access_token', 'user'],
      );
      if (status === StatusCodes.Http200 && entity) {
        return this.apiClient.response(status, entity);
      }
    } catch (err) {
      console.log('err', err);
      throw err;
    }
    return null;
  }

  async register(data: {
    /** Legacy login name; new registrations use e-mail instead. */
    username?: string;
    email?: string;
    password?: string;
    password_confirmation?: string;
    first_name?: string;
    last_name?: string;
    firstName?: string;
    lastName?: string;
    household_name?: string;
  }): SingleEntityResponse<{ access_token: string; token: string; user: RawApiUser }> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/register`,
        data,
        { silent: true },
      );
      if (isMaintenanceModeResponse(status, response)) {
        return this.apiClient.response(StatusCodes.Http503, response);
      }
      const entity = unwrapApiEntity<{ access_token: string; token: string; user: RawApiUser }>(
        response,
        ['access_token', 'user'],
      );
      if ((status === StatusCodes.Http200 || status === StatusCodes.Http201) && entity) {
        return this.apiClient.response(status as StatusCodes.Http200 | StatusCodes.Http201, entity);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  async logout(): EmptyResponse {
    try {
      const [status, response] = await this.apiClient.postJson(`${this.baseEndpoint}/logout`);
      if (status === StatusCodes.Http200) {
        return this.apiClient.response(status, null);
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }

  /*
   * Unlike the other clients, me() must surface the real HTTP status: the
   * caller has to tell a definitive 401 (token invalid/expired -> log out)
   * apart from transient failures (network error, 5xx, 429 -> keep the
   * token and retry). Network errors are rethrown for the same reason.
   * Swallowing everything into null here is what logged users out on a
   * flaky refresh.
   */
  async me(): Promise<ApiClientResponse<StatusCodes, RawApiUser | object | null>> {
    const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/me`);
    if (isMaintenanceModeResponse(status, response)) {
      return this.apiClient.response(StatusCodes.Http503, response);
    }
    const entity = unwrapApiEntity<RawApiUser>(response, ['id']);
    if (status === StatusCodes.Http200 && entity) {
      return this.apiClient.response(status, entity);
    }
    return this.apiClient.response(status as StatusCodes, response);
  }

  /*
   * Surfaces the real status/body on failure (e.g. 422 when the e-mail is
   * taken or the current password required for an e-mail change is wrong)
   * so the form can show the backend's error. Network errors are rethrown.
   */
  async updateProfile(data: {
    firstName?: string;
    lastName?: string;
    email?: string;
    current_password?: string;
    password?: string;
    password_confirmation?: string;
  }): Promise<[string, object | null]> {
    return this.apiClient.putJson(`${this.baseEndpoint}/me`, data);
  }

  /*
   * Password reset + invitation flows. These surface the raw
   * [status, body] tuple so callers can show the backend's Hungarian
   * error message and the honest `mail_configured` flag; network errors
   * are rethrown by the underlying client.
   */
  async forgotPassword(data: { email: string }): Promise<[string, object | null]> {
    return this.apiClient.postJson(`${this.baseEndpoint}/forgot-password`, data, {
      silent: true,
    });
  }

  async resetPassword(data: {
    email: string;
    token: string;
    password: string;
    password_confirmation: string;
  }): Promise<[string, object | null]> {
    return this.apiClient.postJson(`${this.baseEndpoint}/reset-password`, data, {
      silent: true,
    });
  }

  async getInvitation(token: string): Promise<[string, object | null]> {
    return this.apiClient.getJson(
      `${this.baseEndpoint}/invitations/${encodeURIComponent(token)}`,
      { silent: true },
    );
  }

  async acceptInvitation(
    token: string,
    data: {
      first_name: string;
      last_name: string;
      email: string;
      password: string;
      password_confirmation: string;
    },
  ): Promise<[string, object | null]> {
    return this.apiClient.postJson(
      `${this.baseEndpoint}/invitations/${encodeURIComponent(token)}/accept`,
      data,
      { silent: true },
    );
  }

  /*
   * Surfaces the real status/body on failure (e.g. 422 for a wrong current
   * password) so the form can show the backend's error instead of a generic
   * one. Network errors are rethrown.
   */
  async changePassword(data: {
    current_password: string;
    password: string;
    password_confirmation: string;
  }): Promise<
    ApiClientResponse<StatusCodes, { message: string; must_change_password: boolean } | object | null>
  > {
    const [status, response] = await this.apiClient.postJson(
      `${this.baseEndpoint}/me/change-password`,
      data,
    );
    if (status === StatusCodes.Http200 && isSingleEntityApiResponse<{ message: string; must_change_password: boolean }>(response, ['message'])) {
      return this.apiClient.response(status, response);
    }
    return this.apiClient.response(status as StatusCodes, response);
  }

  /*
   * Passkeys (Face ID). These surface the raw [status, body] tuple so
   * callers can show the backend's Hungarian error message; network
   * errors are rethrown by the underlying client.
   */
  async passkeyLoginOptions(): Promise<[string, object | null]> {
    return this.apiClient.postJson(`${this.baseEndpoint}/passkeys/login/options`, null, {
      silent: true,
    });
  }

  async passkeyLogin(data: {
    ceremony_token: string;
    credential: object;
  }): Promise<[string, object | null]> {
    return this.apiClient.postJson(`${this.baseEndpoint}/passkeys/login`, data, {
      silent: true,
    });
  }

  async listPasskeys(): Promise<[string, object | null]> {
    return this.apiClient.getJson(`${this.baseEndpoint}/me/passkeys`);
  }

  async passkeyRegistrationOptions(): Promise<[string, object | null]> {
    return this.apiClient.postJson(`${this.baseEndpoint}/me/passkeys/options`);
  }

  async registerPasskey(data: {
    name: string;
    ceremony_token: string;
    credential: object;
  }): Promise<[string, object | null]> {
    return this.apiClient.postJson(`${this.baseEndpoint}/me/passkeys`, data);
  }

  async deletePasskey(id: number): Promise<[string, object | null]> {
    return this.apiClient.deleteJson(`${this.baseEndpoint}/me/passkeys/${id}`);
  }

  async dismissProductUpdate(productUpdateId: number): SingleEntityResponse<{ data: null }> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/me/product-updates/${productUpdateId}/dismiss`,
      );
      if (status === StatusCodes.Http200) {
        return this.apiClient.response(status, response as { data: null });
      }
    } catch (err) {
      console.log('err', err);
    }
    return null;
  }
}
