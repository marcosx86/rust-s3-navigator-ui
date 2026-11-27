import createClient from 'openapi-fetch';
import type { components, paths } from './schema';

export type ErrorEnvelope = components['schemas']['ErrorEnvelope'];
export type ErrorBody = components['schemas']['ErrorBody'];
export type ProfileResponse = components['schemas']['ProfileResponse'];
export type SystemCapabilitiesResponse =
  components['schemas']['SystemCapabilitiesResponse'];

export const apiClient = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL || '',
});

/**
 * Extracts a human-readable message from an ErrorEnvelope payload or unknown error.
 */
export function parseApiError(payload: unknown): ErrorBody | null {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof (payload as { error?: unknown }).error === 'object' &&
    (payload as { error?: unknown }).error !== null
  ) {
    return (payload as ErrorEnvelope).error;
  }
  return null;
}
