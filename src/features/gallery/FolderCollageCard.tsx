import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Folder, Trash2 } from 'lucide-react';
import {
  apiClient,
  getApiBaseUrl,
  unwrapApiResult,
  type NavItem,
} from '../../api/client';
import type { CapabilityGate } from '../permissions/helpers';

interface FolderCollageCardProps {
  profileId: string;
  bucket: string;
  folder: NavItem;
  canReadMedia: boolean;
  showFolderCovers?: boolean;
  focused?: boolean;
  deleteGate: CapabilityGate;
  onOpenFolder: (prefix: string) => void;
  onDeletePrefix: (prefix: string) => void;
}

export function FolderCollageCard({
  profileId,
  bucket,
  folder,
  canReadMedia,
  showFolderCovers = true,
  focused = false,
  deleteGate,
  onOpenFolder,
  onDeletePrefix,
}: FolderCollageCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || visible) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  const coverQuery = useQuery({
    queryKey: ['folder-cover', profileId, bucket, folder.key],
    enabled: showFolderCovers && visible && canReadMedia && Boolean(profileId && bucket),
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/folder-cover',
        {
          params: {
            path: { profile_id: profileId, bucket },
            query: { prefix: folder.key },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to fetch folder cover');
    },
  });

  const coverItems = coverQuery.data?.items ?? [];
  const apiBase = getApiBaseUrl();

  return (
    <div
      ref={cardRef}
      data-item-key={folder.key}
      data-focused={focused ? 'true' : undefined}
      className={`group relative flex flex-col overflow-hidden rounded-xl border bg-white shadow-2xs transition-all dark:bg-slate-900 ${
        focused
          ? 'border-sky-500 ring-2 ring-sky-500 ring-offset-2 dark:border-sky-400 dark:ring-offset-slate-950'
          : 'border-slate-200 hover:border-sky-400/80 hover:shadow-md dark:border-slate-800 dark:hover:border-sky-500/60'
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenFolder(folder.key)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left dark:bg-slate-800/70"
      >
        {coverItems.length >= 2 ? (
          <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 bg-slate-200 dark:bg-slate-800">
            {[0, 1, 2, 3].map((slot) => {
              const cov = coverItems[slot];
              if (!cov) {
                return (
                  <div
                    key={slot}
                    className="flex items-center justify-center bg-slate-100 dark:bg-slate-900/70"
                  >
                    <Folder className="h-4 w-4 text-slate-300 dark:text-slate-700" />
                  </div>
                );
              }
              const src = cov.thumbnail_url.startsWith('http')
                ? cov.thumbnail_url
                : `${apiBase}${cov.thumbnail_url}`;
              return (
                <img
                  key={cov.key}
                  src={src}
                  alt={cov.key}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              );
            })}
          </div>
        ) : coverItems.length === 1 ? (
          <img
            src={
              coverItems[0].thumbnail_url.startsWith('http')
                ? coverItems[0].thumbnail_url
                : `${apiBase}${coverItems[0].thumbnail_url}`
            }
            alt={coverItems[0].key}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Folder className="h-12 w-12 text-amber-400/90 transition-transform duration-200 group-hover:scale-110" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-2.5 pt-8">
          <div className="flex items-center gap-1.5 text-white">
            <Folder className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate text-xs font-semibold">{folder.name}</span>
          </div>
        </div>
      </button>

      <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs">
        <button
          type="button"
          onClick={() => onOpenFolder(folder.key)}
          className="truncate font-medium text-slate-800 hover:text-sky-600 dark:text-slate-200 dark:hover:text-sky-400"
          title={folder.key}
        >
          {folder.name}
        </button>

        <button
          type="button"
          disabled={deleteGate.isDenied}
          aria-disabled={deleteGate.isDenied}
          title={
            deleteGate.isDenied
              ? deleteGate.tooltip
              : `Delete folder ${folder.name} recursively`
          }
          aria-label={`Delete folder ${folder.name}`}
          onClick={() => onDeletePrefix(folder.key)}
          className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-rose-950/40"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
