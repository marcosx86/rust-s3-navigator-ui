import type { components } from './schema';

export type ErrorEnvelope = components['schemas']['ErrorEnvelope'];
export type ErrorBody = components['schemas']['ErrorBody'];
export type ErrorCode = components['schemas']['ErrorCode'];

/**
 * Extracts a structured `ErrorBody` from a backend `ErrorEnvelope` JSON payload.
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

/**
 * Typed frontend API error wrapping backend `ErrorBody` metadata.
 */
export class ApiError extends Error {
  readonly code?: ErrorCode;
  readonly status: number;
  readonly action?: string;
  readonly resource?: string;
  readonly requestId?: string;
  readonly body: ErrorBody | null;

  constructor(message: string, status: number, body: ErrorBody | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.code;
    this.action = body?.action ?? undefined;
    this.resource = body?.resource ?? undefined;
    this.requestId = body?.request_id;
    this.body = body;
  }
}

/**
 * Normalizes an `openapi-fetch` error payload or unknown thrown value into an [`ApiError`].
 */
export function toApiError(
  errorPayload: unknown,
  fallbackMessage = 'Request failed',
  httpStatus = 500,
): ApiError {
  if (errorPayload instanceof ApiError) {
    return errorPayload;
  }
  const body = parseApiError(errorPayload);
  if (body) {
    return new ApiError(body.message, body.status ?? httpStatus, body);
  }
  if (errorPayload instanceof Error) {
    return new ApiError(errorPayload.message || fallbackMessage, httpStatus, null);
  }
  if (typeof errorPayload === 'string' && errorPayload.trim().length > 0) {
    return new ApiError(errorPayload, httpStatus, null);
  }
  return new ApiError(fallbackMessage, httpStatus, null);
}
