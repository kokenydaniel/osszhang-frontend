import { getApiErrorMessage, getValidationFieldError } from '@/helpers/api-error-message';

const FIELD_MESSAGES: Record<string, string> = {
  email: 'Ez az e-mail-cím nem érvényes, vagy már tartozik hozzá fiók.',
  password: 'A jelszó nem felel meg a követelményeknek, vagy nem egyezik a megerősítéssel.',
  password_confirmation: 'A két jelszó nem egyezik.',
  current_password: 'A jelenlegi jelszó nem megfelelő.',
  token: 'Ez a link érvénytelen vagy lejárt. Kérj újat.',
  first_name: 'Add meg a keresztnevedet.',
  last_name: 'Add meg a vezetéknevedet.',
  household_name: 'Adj nevet a háztartásnak.',
  username: 'Ez a felhasználónév nem érvényes, vagy már foglalt.',
};

/**
 * Hungarian message for a failed auth form (forgot/reset password,
 * invitation, profile e-mail change). Backend validation errors are
 * mapped by field so a raw English Laravel string never reaches the UI;
 * a Hungarian general `message` from the backend is shown as-is.
 */
export function authFormErrorMessage(
  status: string | number,
  body: object | null,
  fallback: string,
): string {
  for (const [field, message] of Object.entries(FIELD_MESSAGES)) {
    if (getValidationFieldError(body, field)) return message;
  }
  return getApiErrorMessage(status, body, fallback);
}
