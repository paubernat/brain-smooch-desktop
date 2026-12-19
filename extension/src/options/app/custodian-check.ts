// Client-side check of the custodian form (the service checks again).
import { t } from '../i18n';

export const MIN_PASSWORD_LENGTH = 8;

export function custodianFormError(name: string, password: string, confirm: string): string | null {
  if (!name.trim()) return t('custodian.error.name');
  if (password.length < MIN_PASSWORD_LENGTH) return t('custodian.error.short', { min: MIN_PASSWORD_LENGTH });
  if (password !== confirm) return t('custodian.error.mismatch');
  return null;
}
