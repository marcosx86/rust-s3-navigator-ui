import { describe, expect, it } from 'vitest';
import { apiClient, parseApiError, type ErrorEnvelope } from '../src/api/client';
import type { components, paths } from '../src/api/schema';

describe('OpenAPI typed API contract', () => {
  it('binds expected backend endpoints cleanly', () => {
    type HealthOp = paths['/healthz']['get'];
    type ReadyOp = paths['/readyz']['get'];
    type ProfilesOp = paths['/api/v1/profiles']['get'];
    type BucketPermsOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/permissions']['get'];
    type ObjectsOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/objects']['get'];
    type MediaThumbOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/media/thumbnail']['get'];
    type MediaMetaOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/media/metadata']['get'];
    type FolderCoverOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/media/folder-cover']['get'];
    type VideoTracksOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/video/tracks']['get'];
    type HlsCreateOp = paths['/api/v1/profiles/{profile_id}/buckets/{bucket}/video/hls/sessions']['post'];
    type PermReport = components['schemas']['BucketPermissionReport'];
    type ObjList = components['schemas']['ObjectListResponse'];
    type PaginationMeta = components['schemas']['PicasaPagination'];
    type ThumbSize = components['schemas']['ThumbSize'];
    type MediaMeta = components['schemas']['MediaMetadataResponse'];
    type FolderCover = components['schemas']['FolderCoverResponse'];
    type VideoTracks = components['schemas']['VideoTracksReport'];
    type HlsSession = components['schemas']['HlsSessionResponse'];
    type PlaybackRec = components['schemas']['PlaybackRecommendation'];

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
      '/api/v1/profiles/{profile_id}/buckets',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/folders',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/metadata',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/download',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/object',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/multipart/initiate',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/multipart/{upload_id}/parts/{part_number}',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/multipart/{upload_id}/complete',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/multipart/{upload_id}',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/copy',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/move',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/delete-batch',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/tags',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/presign',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/thumbnail',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/metadata',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/folder-cover',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/storyboard.vtt',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/storyboard.jpg',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/preview',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/video/stream',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/video/tracks',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/video/subtitles/{track_file}',
      '/api/v1/profiles/{profile_id}/buckets/{bucket}/video/hls/sessions',
      '/api/v1/video/hls/{session_id}/master.m3u8',
      '/api/v1/video/hls/{session_id}/{rendition}/{file}',
      '/api/v1/video/hls/{session_id}',
    ];

    // Compile-time type assertions
    const _typeCheck: [
      HealthOp?,
      ReadyOp?,
      ProfilesOp?,
      BucketPermsOp?,
      ObjectsOp?,
      MediaThumbOp?,
      MediaMetaOp?,
      FolderCoverOp?,
      VideoTracksOp?,
      HlsCreateOp?,
      PermReport?,
      ObjList?,
      PaginationMeta?,
      ThumbSize?,
      MediaMeta?,
      FolderCover?,
      VideoTracks?,
      HlsSession?,
      PlaybackRec?,
    ] = [];
    expect(_typeCheck).toEqual([]);
    expect(expectedPaths).toHaveLength(41);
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
