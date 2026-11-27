import { describe, expect, it } from 'vitest';
import { apiClient, parseApiError, type ErrorEnvelope } from '../src/api/client';
import type { components, paths } from '../src/api/schema';

describe('OpenAPI typed API contract', () => {
  it('binds expected backend endpoints cleanly', () => {
    type HealthOp = paths['/healthz']['get'];
    type ReadyOp = paths['/readyz']['get'];
    type ProfilesOp = paths['/api/v1/profiles']['get'];
    type BucketPermsOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/permissions']['get'];
    type PermReport = components['schemas']['BucketPermissionReport'];

    const expectedPaths: Array<keyof paths> = [
      '/healthz',
      '/readyz',
      '/api/v1/system/capabilities',
      '/api/v1/profiles',
      '/api/v1/profiles/{profile_id}',
      '/api/v1/profiles/{profile_id}/default',
      '/api/v1/profiles/{profile_id}/test',
      '/api/v1/profiles/test-adhoc',
      '/api/v1/profiles/{profile_id}/permissions',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/permissions',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/permissions/probe',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/policy',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/acl',
    ];

    // Compile-time type assertions
    const _typeCheck: [HealthOp?, ReadyOp?, ProfilesOp?, BucketPermsOp?, PermReport?] = [];
    expect(_typeCheck).toEqual([]);
    expect(expectedPaths).toHaveLength(13);
    expect(apiClient).toBeDefined();
  });

  it('extracts ErrorBody from standard backend ErrorEnvelope', () => {
    const sample: ErrorEnvelope = {
      error: {
        code: 'S3_ACCESS_DENIED',
        message: 'Access denied',
        status: 403,
        action: 'list_buckets',
        resource: 's3://bucket',
        request_id: 'req-123',
      },
    };
    const parsed = parseApiError(sample);
    expect(parsed?.code).toBe('S3_ACCESS_DENIED');
    expect(parsed?.status).toBe(403);
    expect(parsed?.request_id).toBe('req-123');
    expect(parseApiError({ message: 'non-envelope' })).toBeNull();
  });
});
