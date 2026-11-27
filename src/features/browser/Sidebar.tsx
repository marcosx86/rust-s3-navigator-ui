import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Database,
  Folder,
  HardDrive,
  PanelLeftClose,
  Server,
} from 'lucide-react';
import type {
  BucketListResponse,
  BucketPermissionReport,
  NavItem,
  ProfileResponse,
  SystemCapabilitiesResponse,
} from '../../api/client';
import { PermissionBadge } from '../permissions/PermissionBadge';
import { ProfileSwitcher } from '../profiles/ProfileSwitcher';

interface SidebarProps {
  collapsed: boolean;
  profiles: ProfileResponse[];
  activeProfileId: string;
  bucketsData?: BucketListResponse;
  bucketsLoading: boolean;
  activeBucket: string;
  effectivePrefix: string;
  foldersInPrefix: NavItem[];
  permissions?: BucketPermissionReport | null;
  capabilities?: SystemCapabilitiesResponse;
  onToggleCollapse: () => void;
  onSelectProfile: (id: string) => void;
  onOpenManageProfiles: () => void;
  onSelectBucket: (bucket: string) => void;
  onSelectPrefix: (prefix: string) => void;
  onOpenPermissions: () => void;
}

export function Sidebar({
  collapsed,
  profiles,
  activeProfileId,
  bucketsData,
  bucketsLoading,
  activeBucket,
  effectivePrefix,
  foldersInPrefix,
  permissions,
  capabilities,
  onToggleCollapse,
  onSelectProfile,
  onOpenManageProfiles,
  onSelectBucket,
  onSelectPrefix,
  onOpenPermissions,
}: SidebarProps) {
  const [manualBucket, setManualBucket] = useState('');

  if (collapsed) return null;

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualBucket.trim();
    if (!cleaned) return;
    onSelectBucket(cleaned);
    setManualBucket('');
  };

  const buckets = bucketsData?.buckets ?? [];

  return (
    <aside
      data-testid="workspace-sidebar"
      className="flex h-full w-72 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white shadow-xs">
            <HardDrive className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Rust S3 Navigator
            </div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Studio Explorer
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <div className="thin-scrollbar flex-1 space-y-5 overflow-y-auto p-4">
        <ProfileSwitcher
          profiles={profiles}
          activeProfileId={activeProfileId}
          onSelectProfile={onSelectProfile}
          onOpenManageProfiles={onOpenManageProfiles}
        />

        {/* Buckets Section */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Buckets
            </span>
            {activeBucket && (
              <PermissionBadge
                badge={permissions?.summary_badge}
                onClick={onOpenPermissions}
              />
            )}
          </div>

          {bucketsData?.warning && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {bucketsData.warning}
            </p>
          )}

          {bucketsLoading ? (
            <div className="space-y-1.5">
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : buckets.length > 0 ? (
            <ul className="space-y-1">
              {buckets.map((b) => {
                const isSelected = b.name === activeBucket;
                return (
                  <li key={b.name}>
                    <button
                      type="button"
                      onClick={() => onSelectBucket(b.name)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Database className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span className="truncate">{b.name}</span>
                      </span>
                      {b.access === 'direct_configured' && (
                        <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          default
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No buckets listed. Enter a bucket name directly below.
            </p>
          )}

          {(bucketsData?.list_buckets_denied || buckets.length === 0 || activeBucket) && (
            <form onSubmit={handleManualSubmit} className="pt-1">
              <label htmlFor="direct-bucket-input" className="sr-only">
                Direct bucket name
              </label>
              <div className="flex gap-1.5">
                <input
                  id="direct-bucket-input"
                  aria-label="Direct bucket name"
                  type="text"
                  value={manualBucket}
                  onChange={(e) => setManualBucket(e.target.value)}
                  placeholder="Enter bucket name…"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="submit"
                  aria-label="Open direct bucket"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Subfolders Quick Tree */}
        {activeBucket && foldersInPrefix.length > 0 && (
          <section className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Folders</span>
              {effectivePrefix && (
                <button
                  type="button"
                  onClick={() => onSelectPrefix('')}
                  className="font-normal text-sky-600 hover:underline dark:text-sky-400"
                >
                  Root
                </button>
              )}
            </div>
            <ul className="space-y-0.5">
              {foldersInPrefix.slice(0, 20).map((f) => (
                <li key={f.key}>
                  <button
                    type="button"
                    onClick={() => onSelectPrefix(f.key)}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    title={f.key}
                  >
                    <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />
                    <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span className="truncate">{f.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Capabilities Footer */}
      <div className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <Server className="h-3.5 w-3.5 text-emerald-500" />
            {capabilities ? `Backend v${capabilities.version}` : 'Connecting…'}
          </span>
          {capabilities && (
            <span className={capabilities.ffmpeg_available ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
              FFmpeg {capabilities.ffmpeg_available ? 'ready' : 'missing'}
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}
