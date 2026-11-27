import createClient from 'openapi-fetch';
import type { components, paths } from './schema';
import {
  ApiError,
  parseApiError,
  toApiError,
  type ErrorBody,
  type ErrorEnvelope,
} from './errors';

export { ApiError, parseApiError, toApiError, type ErrorBody, type ErrorEnvelope };

export type AclResponse = components['schemas']['AclResponse'];
export type AdhocTestProfileRequest = components['schemas']['AdhocTestProfileRequest'];
export type BreadcrumbItem = components['schemas']['BreadcrumbItem'];
export type BucketEntry = components['schemas']['BucketEntry'];
export type BucketListResponse = components['schemas']['BucketListResponse'];
export type BucketPermissionReport = components['schemas']['BucketPermissionReport'];
export type BucketPolicyResponse = components['schemas']['BucketPolicyResponse'];
export type CapabilityDecision = components['schemas']['CapabilityDecision'];
export type CapabilityKey = components['schemas']['CapabilityKey'];
export type CapabilitySource = components['schemas']['CapabilitySource'];
export type CapabilityStatus = components['schemas']['CapabilityStatus'];
export type ChecksumMode = components['schemas']['ChecksumMode'];
export type ConfigSource = components['schemas']['ConfigSource'];
export type CopyObjectRequest = components['schemas']['CopyObjectRequest'];
export type CreateProfileRequest = components['schemas']['CreateProfileRequest'];
export type DeleteBatchRequest = components['schemas']['DeleteBatchRequest'];
export type DeleteBatchResponse = components['schemas']['DeleteBatchResponse'];
export type FolderCoverResponse = components['schemas']['FolderCoverResponse'];
export type MediaFilter = components['schemas']['MediaFilter'];
export type MediaKind = components['schemas']['MediaKind'];
export type MediaMetadataResponse = components['schemas']['MediaMetadataResponse'];
export type MoveObjectRequest = components['schemas']['MoveObjectRequest'];
export type NavItem = components['schemas']['NavItem'];
export type ObjectListResponse = components['schemas']['ObjectListResponse'];
export type ObjectMetadataResponse = components['schemas']['ObjectMetadataResponse'];
export type ObjectTag = components['schemas']['ObjectTag'];
export type PermissionSummaryBadge = components['schemas']['PermissionSummaryBadge'];
export type PicasaPagination = components['schemas']['PicasaPagination'];
export type PresignMethod = components['schemas']['PresignMethod'];
export type PresignResponse = components['schemas']['PresignResponse'];
export type ProfileListResponse = components['schemas']['ProfileListResponse'];
export type ProfileResponse = components['schemas']['ProfileResponse'];
export type ProfileTestResult = components['schemas']['ProfileTestResult'];
export type ServicePermissionReport = components['schemas']['ServicePermissionReport'];
export type SortField = components['schemas']['SortField'];
export type SortOrder = components['schemas']['SortOrder'];
export type SystemCapabilitiesResponse = components['schemas']['SystemCapabilitiesResponse'];
export type ThumbSize = components['schemas']['ThumbSize'];
export type UpdateProfileRequest = components['schemas']['UpdateProfileRequest'];

export interface AccessDeniedEvent {
  profileId?: string;
  bucket?: string;
  error: ErrorBody;
}

type AccessDeniedListener = (event: AccessDeniedEvent) => void;

const accessDeniedListeners = new Set<AccessDeniedListener>();

/**
 * Subscribe to global `403 S3_ACCESS_DENIED` events so permission queries invalidate immediately.
 */
export function onAccessDenied(listener: AccessDeniedListener): () => void {
  accessDeniedListeners.add(listener);
  return () => {
    accessDeniedListeners.delete(listener);
  };
}

export function emitAccessDenied(event: AccessDeniedEvent): void {
  for (const listener of accessDeniedListeners) {
    listener(event);
  }
}

export function getApiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL || '';
}

function getClientBaseUrl(): string {
  const configured = getApiBaseUrl();
  if (configured) return configured;
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
  ) {
    return window.location.origin;
  }
  return 'http://localhost';
}

export const apiClient = createClient<paths>({
  baseUrl: getClientBaseUrl(),
  // Resolve globalThis.fetch dynamically per request so test spies/interceptors always apply
  fetch: (request: Request) => globalThis.fetch(request),
});

apiClient.use({
  async onResponse({ request, response }) {
    if (response.status === 403) {
      try {
        const cloned = response.clone();
        const json: unknown = await cloned.json();
        const parsed = parseApiError(json);
        if (parsed && parsed.code === 'S3_ACCESS_DENIED') {
          const url = new URL(request.url, 'http://localhost');
          const match = url.pathname.match(
            /^\/api\/v1\/profiles\/([^/]+)\/buckets\/([^/]+)\//,
          );
          emitAccessDenied({
            profileId: match ? decodeURIComponent(match[1]) : undefined,
            bucket: match ? decodeURIComponent(match[2]) : undefined,
            error: parsed,
          });
        }
      } catch {
        // Ignore non-JSON 403 responses
      }
    }
    return response;
  },
});

export function extractProfileBucketFromPath(urlOrPath: string): {
  profileId?: string;
  bucket?: string;
} {
  try {
    const url = new URL(urlOrPath, 'http://localhost');
    const match = url.pathname.match(
      /^\/api\/v1\/profiles\/([^/]+)\/buckets\/([^/]+)\//,
    );
    if (!match) return {};
    return {
      profileId: decodeURIComponent(match[1]),
      bucket: decodeURIComponent(match[2]),
    };
  } catch {
    return {};
  }
}

export function unwrapApiResult<T>(
  result: { data?: T; error?: unknown; response: Response },
  fallbackMessage?: string,
): T {
  if (result.error !== undefined || result.data === undefined) {
    throw toApiError(
      result.error,
      fallbackMessage ?? `HTTP ${result.response.status}`,
      result.response.status,
    );
  }
  return result.data;
}

export function buildThumbnailUrl(
  profileId: string,
  bucket: string,
  key: string,
  size: ThumbSize,
): string {
  const base = getApiBaseUrl();
  const p = encodeURIComponent(profileId);
  const b = encodeURIComponent(bucket);
  const k = encodeURIComponent(key);
  return `${base}/api/v1/profiles/${p}/buckets/${b}/media/thumbnail?key=${k}&size=${size}`;
}

export function buildPreviewUrl(profileId: string, bucket: string, key: string): string {
  const base = getApiBaseUrl();
  const p = encodeURIComponent(profileId);
  const b = encodeURIComponent(bucket);
  const k = encodeURIComponent(key);
  return `${base}/api/v1/profiles/${p}/buckets/${b}/media/preview?key=${k}`;
}

export function buildDownloadUrl(profileId: string, bucket: string, key: string): string {
  const base = getApiBaseUrl();
  const p = encodeURIComponent(profileId);
  const b = encodeURIComponent(bucket);
  const k = encodeURIComponent(key);
  return `${base}/api/v1/profiles/${p}/buckets/${b}/object/download?key=${k}`;
}

export function buildVideoStreamUrl(profileId: string, bucket: string, key: string): string {
  const base = getApiBaseUrl();
  const p = encodeURIComponent(profileId);
  const b = encodeURIComponent(bucket);
  const k = encodeURIComponent(key);
  return `${base}/api/v1/profiles/${p}/buckets/${b}/video/stream?key=${k}`;
}
