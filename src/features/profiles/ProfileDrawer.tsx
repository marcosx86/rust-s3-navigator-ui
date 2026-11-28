import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Edit3, Plus, Star, Trash2 } from 'lucide-react';
import {
  apiClient,
  toApiError,
  unwrapApiResult,
  type ProfileResponse,
} from '../../api/client';
import { Drawer } from '../../components/Modal';
import { useToasts } from '../../components/ToastProvider';
import { ProfileForm } from './ProfileForm';

interface ProfileDrawerProps {
  open: boolean;
  profiles: ProfileResponse[];
  activeProfileId: string;
  disableEscape?: boolean;
  onClose: () => void;
  onSelectProfile: (profileId: string) => void;
}

export function ProfileDrawer({
  open,
  profiles,
  activeProfileId,
  disableEscape = false,
  onClose,
  onSelectProfile,
}: ProfileDrawerProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editing, setEditing] = useState<ProfileResponse | undefined>(undefined);

  const setDefaultMut = useMutation({
    mutationFn: async (profileId: string) => {
      const res = await apiClient.POST('/api/v1/profiles/{profile_id}/default', {
        params: { path: { profile_id: profileId } },
      });
      return unwrapApiResult(res, 'Failed to set default profile');
    },
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      pushToast({ variant: 'success', title: `'${updated.name}' is now default` });
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Set default failed', description: toApiError(err).message });
    },
  });

  const deleteMut = useMutation({
    mutationFn: async (profileId: string) => {
      const res = await apiClient.DELETE('/api/v1/profiles/{profile_id}', {
        params: { path: { profile_id: profileId } },
      });
      if (res.error) {
        throw toApiError(res.error, 'Failed to delete profile', res.response.status);
      }
    },
    onSuccess: async (_data, deletedId) => {
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      if (deletedId === activeProfileId) {
        const remaining = profiles.filter((p) => p.id !== deletedId);
        onSelectProfile(remaining[0]?.id ?? '');
      }
      pushToast({ variant: 'success', title: 'Profile removed' });
    },
    onError: (err) => {
      pushToast({ variant: 'error', title: 'Delete failed', description: toApiError(err).message });
    },
  });

  const handleClose = () => {
    setMode('list');
    setEditing(undefined);
    onClose();
  };

  return (
    <Drawer
      open={open}
      disableEscape={disableEscape}
      title={
        mode === 'create'
          ? 'New S3 Connection Profile'
          : mode === 'edit'
            ? `Edit Profile: ${editing?.name ?? ''}`
            : 'S3 Connection Profiles'
      }
      subtitle="Settings resolve via CLI > Env > .env > config.toml and save atomically (0600)."
      onClose={handleClose}
      wide
    >
      {mode === 'create' || mode === 'edit' ? (
        <ProfileForm
          initialProfile={editing}
          onCancel={() => {
            setMode('list');
            setEditing(undefined);
          }}
          onSaved={async (saved) => {
            await queryClient.invalidateQueries({ queryKey: ['profiles'] });
            await queryClient.invalidateQueries({ queryKey: ['buckets', saved.id] });
            onSelectProfile(saved.id);
            pushToast({
              variant: 'success',
              title: mode === 'create' ? `Profile '${saved.name}' created` : `Profile '${saved.name}' updated`,
            });
            setMode('list');
            setEditing(undefined);
          }}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {profiles.length} configured profile(s)
            </span>
            <button
              type="button"
              onClick={() => {
                setEditing(undefined);
                setMode('create');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Plus className="h-3.5 w-3.5" />
              New Profile
            </button>
          </div>

          {profiles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No connection profiles configured yet. Click <strong>New Profile</strong> to connect to
              AWS S3, MinIO, R2, or any S3-compatible store.
            </div>
          ) : (
            <div className="space-y-2.5">
              {profiles.map((p) => {
                const isActive = p.id === activeProfileId;
                const overridesCount = Object.keys(p.overridden_fields).length;
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isActive
                        ? 'border-sky-500/70 bg-sky-50/50 dark:border-sky-500/50 dark:bg-sky-950/20'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {p.name}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                              <Check className="h-3 w-3" /> Active
                            </span>
                          )}
                          {p.is_default && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                              Default
                            </span>
                          )}
                          {p.anonymous && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Anonymous
                            </span>
                          )}
                          {overridesCount > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              {overridesCount} override(s)
                            </span>
                          )}
                        </div>
                        <div className="mt-1 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <div className="truncate font-mono">
                            {p.endpoint_url ?? `s3.${p.region}.amazonaws.com`} · {p.region}
                          </div>
                          <div>
                            {p.access_key_id_masked
                              ? `Key: ${p.access_key_id_masked}`
                              : p.anonymous
                                ? 'Unsigned public access'
                                : 'No static key'}
                            {p.root_prefix ? ` · Jail: ${p.root_prefix}` : ''}
                            {p.default_bucket ? ` · Default bucket: ${p.default_bucket}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectProfile(p.id);
                              handleClose();
                            }}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Use
                          </button>
                        )}
                        {!p.is_default && p.writable && (
                          <button
                            type="button"
                            onClick={() => setDefaultMut.mutate(p.id)}
                            title="Set as default profile"
                            aria-label={`Set ${p.name} as default`}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Star className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(p);
                            setMode('edit');
                          }}
                          title="Edit profile"
                          aria-label={`Edit ${p.name}`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={!p.writable || deleteMut.isPending}
                          onClick={() => deleteMut.mutate(p.id)}
                          title={
                            p.writable
                              ? 'Delete profile'
                              : 'Runtime-override profiles cannot be deleted from disk'
                          }
                          aria-label={`Delete ${p.name}`}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
