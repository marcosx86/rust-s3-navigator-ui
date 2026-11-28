import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy as CopyIcon, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  apiClient,
  toApiError,
  unwrapApiResult,
  type NavItem,
  type ObjectTag,
  type PresignMethod,
} from '../../api/client';
import { Modal } from '../../components/Modal';
import { useToasts } from '../../components/ToastProvider';

export type ObjectModalState =
  | { type: 'none' }
  | { type: 'new-folder' }
  | { type: 'copy'; item: NavItem }
  | { type: 'move'; item: NavItem }
  | { type: 'delete-objects'; keys: string[] }
  | { type: 'delete-prefix'; prefix: string }
  | { type: 'tags'; item: NavItem }
  | { type: 'presign'; item: NavItem };

interface ObjectModalsProps {
  profileId: string;
  bucket: string;
  effectivePrefix: string;
  modal: ObjectModalState;
  canWriteTags: boolean;
  canPresignPut: boolean;
  disableEscape?: boolean;
  onClose: () => void;
  onDeletedKeys?: (keys: string[]) => void;
}

export function ObjectModals({
  profileId,
  bucket,
  effectivePrefix,
  modal,
  canWriteTags,
  canPresignPut,
  disableEscape = false,
  onClose,
  onDeletedKeys,
}: ObjectModalsProps) {
  return (
    <>
      {modal.type === 'new-folder' && (
        <NewFolderDialog
          profileId={profileId}
          bucket={bucket}
          effectivePrefix={effectivePrefix}
          disableEscape={disableEscape}
          onClose={onClose}
        />
      )}
      {(modal.type === 'copy' || modal.type === 'move') && (
        <CopyMoveDialog
          mode={modal.type}
          profileId={profileId}
          bucket={bucket}
          item={modal.item}
          disableEscape={disableEscape}
          onClose={onClose}
        />
      )}
      {modal.type === 'delete-objects' && (
        <DeleteObjectsDialog
          profileId={profileId}
          bucket={bucket}
          keys={modal.keys}
          disableEscape={disableEscape}
          onDeleted={(keys) => {
            onDeletedKeys?.(keys);
            onClose();
          }}
          onClose={onClose}
        />
      )}
      {modal.type === 'delete-prefix' && (
        <DeletePrefixDialog
          profileId={profileId}
          bucket={bucket}
          prefix={modal.prefix}
          disableEscape={disableEscape}
          onClose={onClose}
        />
      )}
      {modal.type === 'tags' && (
        <TagEditorDialog
          profileId={profileId}
          bucket={bucket}
          item={modal.item}
          canWriteTags={canWriteTags}
          disableEscape={disableEscape}
          onClose={onClose}
        />
      )}
      {modal.type === 'presign' && (
        <PresignDialog
          profileId={profileId}
          bucket={bucket}
          item={modal.item}
          canPresignPut={canPresignPut}
          disableEscape={disableEscape}
          onClose={onClose}
        />
      )}
    </>
  );
}

function NewFolderDialog({
  profileId,
  bucket,
  effectivePrefix,
  disableEscape,
  onClose,
}: {
  profileId: string;
  bucket: string;
  effectivePrefix: string;
  disableEscape: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [name, setName] = useState('');

  const mut = useMutation({
    mutationFn: async () => {
      const res = await apiClient.POST(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/folders',
        {
          params: { path: { profile_id: profileId, bucket } },
          body: { prefix: effectivePrefix || undefined, name: name.trim() },
        },
      );
      return unwrapApiResult(res, 'Failed to create folder');
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['objects', profileId, bucket] });
      pushToast({ variant: 'success', title: `Folder created: ${created.key}` });
      onClose();
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Create folder failed', description: toApiError(err).message });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    mut.mutate();
  };

  return (
    <Modal open title="Create New Folder" disableEscape={disableEscape} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label htmlFor="new-folder-name" className="block font-medium text-slate-700 dark:text-slate-300">
            Folder Name inside <span className="font-mono">s3://{bucket}/{effectivePrefix}</span>
          </label>
          <input
            id="new-folder-name"
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="vacation-2026"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mut.isPending || !name.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {mut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Create Folder
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CopyMoveDialog({
  mode,
  profileId,
  bucket,
  item,
  disableEscape,
  onClose,
}: {
  mode: 'copy' | 'move';
  profileId: string;
  bucket: string;
  item: NavItem;
  disableEscape: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [destinationKey, setDestinationKey] = useState(item.key);
  const [overwrite, setOverwrite] = useState(false);

  const mut = useMutation({
    mutationFn: async () => {
      if (mode === 'copy') {
        const res = await apiClient.POST(
          '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/copy',
          {
            params: { path: { profile_id: profileId, bucket } },
            body: {
              source_key: item.key,
              destination_key: destinationKey.trim(),
              overwrite,
            },
          },
        );
        return unwrapApiResult(res, 'Copy failed');
      }
      const res = await apiClient.POST(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/move',
        {
          params: { path: { profile_id: profileId, bucket } },
          body: {
            source_key: item.key,
            destination_key: destinationKey.trim(),
            overwrite,
          },
        },
      );
      return unwrapApiResult(res, 'Move failed');
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['objects', profileId, bucket] });
      pushToast({
        variant: 'success',
        title: mode === 'copy' ? 'Object copied' : 'Object moved / renamed',
        description: res.destination_key,
      });
      onClose();
    },
    onError: (err) => {
      pushToast({
        variant: 'error',
        title: mode === 'copy' ? 'Copy failed' : 'Move failed',
        description: toApiError(err).message,
      });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!destinationKey.trim()) return;
    mut.mutate();
  };

  return (
    <Modal
      open
      title={mode === 'copy' ? 'Copy Object' : 'Rename / Move Object'}
      subtitle={`Source: ${item.key}`}
      disableEscape={disableEscape}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label
            htmlFor="dest-key-input"
            className="block font-medium text-slate-700 dark:text-slate-300"
          >
            Destination Object Key
          </label>
          <input
            id="dest-key-input"
            type="text"
            autoFocus
            required
            value={destinationKey}
            onChange={(e) => setDestinationKey(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={overwrite}
            onChange={(e) => setOverwrite(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-600"
          />
          <span>Overwrite destination if key already exists</span>
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mut.isPending || !destinationKey.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {mut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {mode === 'copy' ? 'Copy Object' : 'Move Object'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteObjectsDialog({
  profileId,
  bucket,
  keys,
  disableEscape,
  onDeleted,
  onClose,
}: {
  profileId: string;
  bucket: string;
  keys: string[];
  disableEscape: boolean;
  onDeleted: (keys: string[]) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();

  const mut = useMutation({
    mutationFn: async () => {
      if (keys.length === 1) {
        const res = await apiClient.DELETE(
          '/api/v1/profiles/{profile_id}/buckets/{bucket}/object',
          {
            params: {
              path: { profile_id: profileId, bucket },
              query: { key: keys[0] },
            },
          },
        );
        if (res.error) {
          throw toApiError(res.error, 'Delete failed', res.response.status);
        }
        return keys;
      }
      const res = await apiClient.POST(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/delete-batch',
        {
          params: { path: { profile_id: profileId, bucket } },
          body: { keys },
        },
      );
      const data = unwrapApiResult(res, 'Batch delete failed');
      return data.deleted;
    },
    onSuccess: async (deletedKeys) => {
      await queryClient.invalidateQueries({ queryKey: ['objects', profileId, bucket] });
      pushToast({
        variant: 'success',
        title: `Deleted ${deletedKeys.length} object(s)`,
      });
      onDeleted(deletedKeys);
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Delete failed', description: toApiError(err).message });
    },
  });

  return (
    <Modal open title={`Delete ${keys.length} Object(s)`} disableEscape={disableEscape} onClose={onClose}>
      <div className="space-y-4 text-xs">
        <p className="text-slate-600 dark:text-slate-300">
          This action permanently deletes the selected object(s) from <span className="font-mono">s3://{bucket}</span>:
        </p>
        <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] dark:border-slate-800 dark:bg-slate-950">
          {keys.map((k) => (
            <li key={k} className="truncate">
              {k}
            </li>
          ))}
        </ul>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={mut.isPending}
            onClick={() => mut.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {mut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Confirm Delete
          </button>
        </div>
      </div>
    </Modal>
  );
}

function DeletePrefixDialog({
  profileId,
  bucket,
  prefix,
  disableEscape,
  onClose,
}: {
  profileId: string;
  bucket: string;
  prefix: string;
  disableEscape: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [confirmText, setConfirmText] = useState('');

  const mut = useMutation({
    mutationFn: async () => {
      const res = await apiClient.POST(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects/delete-batch',
        {
          params: { path: { profile_id: profileId, bucket } },
          body: { recursive_prefix: prefix, confirm_prefix: confirmText },
        },
      );
      return unwrapApiResult(res, 'Recursive delete failed');
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['objects', profileId, bucket] });
      pushToast({
        variant: 'success',
        title: `Deleted prefix ${prefix}`,
        description: `Removed ${res.deleted.length} object(s).`,
      });
      onClose();
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Recursive delete failed', description: toApiError(err).message });
    },
  });

  return (
    <Modal open title="Delete Folder Recursively" disableEscape={disableEscape} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (confirmText === prefix) mut.mutate();
        }}
        className="space-y-4 text-xs"
      >
        <p className="text-slate-600 dark:text-slate-300">
          All objects under <span className="font-mono font-semibold text-rose-600">{prefix}</span>{' '}
          will be permanently deleted. Type the exact prefix below to confirm:
        </p>

        <input
          type="text"
          autoFocus
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder={prefix}
          aria-label="Confirm recursive prefix"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mut.isPending || confirmText !== prefix}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {mut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Delete Folder
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TagEditorDialog({
  profileId,
  bucket,
  item,
  canWriteTags,
  disableEscape,
  onClose,
}: {
  profileId: string;
  bucket: string;
  item: NavItem;
  canWriteTags: boolean;
  disableEscape: boolean;
  onClose: () => void;
}) {
  const tagsQuery = useQuery({
    queryKey: ['object-tags', profileId, bucket, item.key],
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/tags',
        {
          params: {
            path: { profile_id: profileId, bucket },
            query: { key: item.key },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to read tags');
    },
  });

  return (
    <Modal open title="Object Tags" subtitle={item.key} disableEscape={disableEscape} onClose={onClose}>
      {tagsQuery.isLoading ? (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading tags…
        </div>
      ) : (
        <TagEditorForm
          key={`${item.key}:${JSON.stringify(tagsQuery.data?.tags ?? [])}`}
          profileId={profileId}
          bucket={bucket}
          itemKey={item.key}
          initialTags={tagsQuery.data?.tags ?? []}
          canWriteTags={canWriteTags}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

function TagEditorForm({
  profileId,
  bucket,
  itemKey,
  initialTags,
  canWriteTags,
  onClose,
}: {
  profileId: string;
  bucket: string;
  itemKey: string;
  initialTags: ObjectTag[];
  canWriteTags: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [rows, setRows] = useState<ObjectTag[]>(initialTags);

  const saveMut = useMutation({
    mutationFn: async () => {
      const cleanTags = rows
        .map((r) => ({ key: r.key.trim(), value: r.value.trim() }))
        .filter((r) => r.key.length > 0);
      const res = await apiClient.PUT(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/tags',
        {
          params: {
            path: { profile_id: profileId, bucket },
            query: { key: itemKey },
          },
          body: { tags: cleanTags },
        },
      );
      return unwrapApiResult(res, 'Failed to save tags');
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['object-tags', profileId, bucket, itemKey],
      });
      pushToast({ variant: 'success', title: 'Object tags updated' });
      onClose();
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Tag update failed', description: toApiError(err).message });
    },
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="space-y-2">
        {rows.length === 0 && (
          <p className="text-slate-500 dark:text-slate-400">
            No tags yet. Add up to 10 key/value tags.
          </p>
        )}
        {rows.map((row, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="text"
              aria-label={`Tag key ${idx + 1}`}
              value={row.key}
              disabled={!canWriteTags}
              onChange={(e) =>
                setRows((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)),
                )
              }
              placeholder="Key"
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-950"
            />
            <input
              type="text"
              aria-label={`Tag value ${idx + 1}`}
              value={row.value}
              disabled={!canWriteTags}
              onChange={(e) =>
                setRows((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                )
              }
              placeholder="Value"
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-950"
            />
            {canWriteTags && (
              <button
                type="button"
                aria-label={`Remove tag ${idx + 1}`}
                onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}

        {canWriteTags && rows.length < 10 && (
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, { key: '', value: '' }])}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Tag
          </button>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium dark:border-slate-700"
        >
          Close
        </button>
        {canWriteTags && (
          <button
            type="button"
            disabled={saveMut.isPending}
            onClick={() => saveMut.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {saveMut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save Tags
          </button>
        )}
      </div>
    </div>
  );
}

function PresignDialog({
  profileId,
  bucket,
  item,
  canPresignPut,
  disableEscape,
  onClose,
}: {
  profileId: string;
  bucket: string;
  item: NavItem;
  canPresignPut: boolean;
  disableEscape: boolean;
  onClose: () => void;
}) {
  const { pushToast } = useToasts();
  const [method, setMethod] = useState<PresignMethod>('GET');
  const [expires, setExpires] = useState(900);
  const [copied, setCopied] = useState(false);

  const mut = useMutation({
    mutationFn: async () => {
      const res = await apiClient.POST(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/presign',
        {
          params: { path: { profile_id: profileId, bucket } },
          body: { key: item.key, method, expires_in_secs: expires },
        },
      );
      return unwrapApiResult(res, 'Failed to generate presigned URL');
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Presign failed', description: toApiError(err).message });
    },
  });

  const handleCopy = async () => {
    if (!mut.data?.url) return;
    await navigator.clipboard?.writeText(mut.data.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Modal open title="Generate Presigned URL" subtitle={item.key} disableEscape={disableEscape} onClose={onClose}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="presign-method" className="block font-medium text-slate-700 dark:text-slate-300">
              HTTP Method
            </label>
            <select
              id="presign-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as PresignMethod)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="GET">GET (Read / Share)</option>
              <option value="PUT" disabled={!canPresignPut}>
                PUT (Overwrite Upload){!canPresignPut ? ' · denied' : ''}
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="presign-ttl" className="block font-medium text-slate-700 dark:text-slate-300">
              Expires In
            </label>
            <select
              id="presign-ttl"
              value={expires}
              onChange={(e) => setExpires(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={300}>5 minutes</option>
              <option value={900}>15 minutes</option>
              <option value={3600}>1 hour</option>
              <option value={86400}>24 hours</option>
              <option value={604800}>7 days</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={mut.isPending}
          onClick={() => mut.mutate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {mut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Generate URL
        </button>

        {mut.data?.url && (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Presigned {mut.data.method} URL
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/50"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <textarea
              readOnly
              rows={3}
              value={mut.data.url}
              className="w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] dark:border-slate-800 dark:bg-slate-900"
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
