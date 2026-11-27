import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  apiClient,
  emitAccessDenied,
  getApiBaseUrl,
  parseApiError,
  toApiError,
  unwrapApiResult,
} from '../../api/client';
import { useToasts } from '../../components/ToastProvider';

const SINGLE_PUT_THRESHOLD_BYTES = 16 * 1024 * 1024;
const MULTIPART_CHUNK_BYTES = 8 * 1024 * 1024;
const MULTIPART_CONCURRENCY = 3;

export type UploadStatus = 'queued' | 'uploading' | 'completed' | 'error' | 'cancelled';

export interface UploadTaskItem {
  id: string;
  profileId: string;
  bucket: string;
  key: string;
  file: File;
  size: number;
  uploadedBytes: number;
  speedBps: number;
  status: UploadStatus;
  multipart: boolean;
  error?: string;
}

interface ActiveHandles {
  cancelled: boolean;
  abortXhrs: Set<XMLHttpRequest>;
  uploadId?: string;
}

export function useUploadManager() {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [tasks, setTasks] = useState<UploadTaskItem[]>([]);
  const handlesRef = useRef<Map<string, ActiveHandles>>(new Map());

  const updateTask = useCallback(
    (id: string, patch: Partial<UploadTaskItem>) => {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    [],
  );

  const runUploadTask = useCallback(
    async (task: UploadTaskItem) => {
      const handle: ActiveHandles = { cancelled: false, abortXhrs: new Set() };
      handlesRef.current.set(task.id, handle);
      updateTask(task.id, { status: 'uploading', error: undefined, uploadedBytes: 0 });
      const startedAt = performance.now();

      try {
        if (task.size <= SINGLE_PUT_THRESHOLD_BYTES) {
          await uploadViaXhr({
            method: 'PUT',
            url: `${getApiBaseUrl()}/api/v1/profiles/${encodeURIComponent(
              task.profileId,
            )}/buckets/${encodeURIComponent(task.bucket)}/object?key=${encodeURIComponent(
              task.key,
            )}`,
            body: task.file,
            contentType: task.file.type || 'application/octet-stream',
            profileId: task.profileId,
            bucket: task.bucket,
            handle,
            onProgress: (loaded) => {
              const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
              updateTask(task.id, {
                uploadedBytes: loaded,
                speedBps: loaded / elapsedSec,
              });
            },
          });
        } else {
          const initRes = await apiClient.POST(
            '/api/v1/profiles/{profile_id}/buckets/{bucket}/multipart/initiate',
            {
              params: {
                path: { profile_id: task.profileId, bucket: task.bucket },
                query: { key: task.key },
              },
              body: { content_type: task.file.type || 'application/octet-stream' },
            },
          );
          const initData = unwrapApiResult(initRes, 'Failed to initiate multipart upload');
          handle.uploadId = initData.upload_id;

          const totalParts = Math.ceil(task.size / MULTIPART_CHUNK_BYTES);
          const partProgress = new Array<number>(totalParts).fill(0);
          const completedParts: Array<{ part_number: number; etag: string }> = [];
          let nextPartIdx = 0;

          const worker = async () => {
            while (!handle.cancelled) {
              const partIdx = nextPartIdx++;
              if (partIdx >= totalParts) break;
              const start = partIdx * MULTIPART_CHUNK_BYTES;
              const end = Math.min(task.size, start + MULTIPART_CHUNK_BYTES);
              const slice = task.file.slice(start, end);
              const partNumber = partIdx + 1;

              const partUrl = `${getApiBaseUrl()}/api/v1/profiles/${encodeURIComponent(
                task.profileId,
              )}/buckets/${encodeURIComponent(
                task.bucket,
              )}/multipart/${encodeURIComponent(
                initData.upload_id,
              )}/parts/${partNumber}?key=${encodeURIComponent(task.key)}`;

              const respText = await uploadViaXhr({
                method: 'PUT',
                url: partUrl,
                body: slice,
                contentType: 'application/octet-stream',
                profileId: task.profileId,
                bucket: task.bucket,
                handle,
                onProgress: (loaded) => {
                  partProgress[partIdx] = loaded;
                  const sum = partProgress.reduce((a, b) => a + b, 0);
                  const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
                  updateTask(task.id, {
                    uploadedBytes: sum,
                    speedBps: sum / elapsedSec,
                  });
                },
              });

              const parsed = JSON.parse(respText) as { part_number: number; etag: string };
              completedParts.push({ part_number: parsed.part_number, etag: parsed.etag });
            }
          };

          await Promise.all(
            Array.from({ length: Math.min(MULTIPART_CONCURRENCY, totalParts) }, worker),
          );

          if (handle.cancelled) {
            await abortMultipartBestEffort(task.profileId, task.bucket, initData.upload_id, task.key);
            updateTask(task.id, { status: 'cancelled' });
            return;
          }

          const completeUrl = `${getApiBaseUrl()}/api/v1/profiles/${encodeURIComponent(
            task.profileId,
          )}/buckets/${encodeURIComponent(
            task.bucket,
          )}/multipart/${encodeURIComponent(
            initData.upload_id,
          )}/complete?key=${encodeURIComponent(task.key)}`;
          const compResp = await fetch(completeUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              parts: completedParts.sort((a, b) => a.part_number - b.part_number),
            }),
          });
          if (!compResp.ok) {
            const errJson: unknown = await compResp.json().catch(() => null);
            throw toApiError(errJson, `Multipart complete failed (HTTP ${compResp.status})`, compResp.status);
          }
        }

        updateTask(task.id, {
          status: 'completed',
          uploadedBytes: task.size,
          speedBps: 0,
        });
        await queryClient.invalidateQueries({
          queryKey: ['objects', task.profileId, task.bucket],
        });
      } catch (err) {
        if (handle.cancelled) {
          if (handle.uploadId) {
            await abortMultipartBestEffort(task.profileId, task.bucket, handle.uploadId, task.key);
          }
          updateTask(task.id, { status: 'cancelled', speedBps: 0 });
        } else {
          const apiErr = toApiError(err, 'Upload failed');
          updateTask(task.id, {
            status: 'error',
            error: apiErr.message,
            speedBps: 0,
          });
          pushToast({
            variant: 'error',
            title: `Upload failed: ${task.file.name}`,
            description: apiErr.message,
          });
        }
      } finally {
        handlesRef.current.delete(task.id);
      }
    },
    [pushToast, queryClient, updateTask],
  );

  const enqueueFiles = useCallback(
    (profileId: string, bucket: string, prefix: string, files: FileList | File[]) => {
      const normalizedPrefix = prefix && !prefix.endsWith('/') ? `${prefix}/` : prefix;
      const newTasks: UploadTaskItem[] = Array.from(files).map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        profileId,
        bucket,
        key: `${normalizedPrefix}${file.name}`,
        file,
        size: file.size,
        uploadedBytes: 0,
        speedBps: 0,
        status: 'queued',
        multipart: file.size > SINGLE_PUT_THRESHOLD_BYTES,
      }));
      setTasks((prev) => [...prev, ...newTasks]);
      for (const task of newTasks) {
        void runUploadTask(task);
      }
    },
    [runUploadTask],
  );

  const cancelTask = useCallback((id: string) => {
    const handle = handlesRef.current.get(id);
    if (handle) {
      handle.cancelled = true;
      for (const xhr of handle.abortXhrs) {
        xhr.abort();
      }
    }
    updateTask(id, { status: 'cancelled', speedBps: 0 });
  }, [updateTask]);

  const retryTask = useCallback(
    (id: string) => {
      const existing = tasks.find((t) => t.id === id);
      if (!existing) return;
      void runUploadTask(existing);
    },
    [runUploadTask, tasks],
  );

  const dismissCompleted = useCallback(() => {
    setTasks((prev) =>
      prev.filter((t) => t.status === 'queued' || t.status === 'uploading'),
    );
  }, []);

  return { tasks, enqueueFiles, cancelTask, retryTask, dismissCompleted };
}

async function abortMultipartBestEffort(
  profileId: string,
  bucket: string,
  uploadId: string,
  key: string,
): Promise<void> {
  try {
    const abortUrl = `${getApiBaseUrl()}/api/v1/profiles/${encodeURIComponent(
      profileId,
    )}/buckets/${encodeURIComponent(bucket)}/multipart/${encodeURIComponent(
      uploadId,
    )}?key=${encodeURIComponent(key)}`;
    await fetch(abortUrl, { method: 'DELETE' });
  } catch {
    // Best-effort abort
  }
}

function parseJsonSafe(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function uploadViaXhr({
  method,
  url,
  body,
  contentType,
  profileId,
  bucket,
  handle,
  onProgress,
}: {
  method: string;
  url: string;
  body: Blob;
  contentType: string;
  profileId: string;
  bucket: string;
  handle: ActiveHandles;
  onProgress: (loaded: number) => void;
}): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    handle.abortXhrs.add(xhr);
    xhr.open(method, url, true);
    xhr.setRequestHeader('Content-Type', contentType);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      handle.abortXhrs.delete(xhr);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.responseText);
        return;
      }
      const payload = parseJsonSafe(xhr.responseText);
      const parsed = parseApiError(payload);
      if (xhr.status === 403 && parsed?.code === 'S3_ACCESS_DENIED') {
        emitAccessDenied({ profileId, bucket, error: parsed });
      }
      reject(toApiError(payload, `HTTP ${xhr.status}`, xhr.status));
    };

    xhr.onerror = () => {
      handle.abortXhrs.delete(xhr);
      reject(new Error('Network error while uploading'));
    };

    xhr.onabort = () => {
      handle.abortXhrs.delete(xhr);
      reject(new Error('Upload cancelled'));
    };

    xhr.send(body);
  });
}
