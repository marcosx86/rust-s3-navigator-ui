import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderOpen, HardDrive, Loader2, ShieldAlert, UploadCloud } from 'lucide-react';
import {
  apiClient,
  buildDownloadUrl,
  onAccessDenied,
  toApiError,
  unwrapApiResult,
  type BucketPermissionReport,
  type NavItem,
} from './api/client';
import { SettingsMenu } from './components/SettingsMenu';
import { SettingsProvider, useSettings } from './components/SettingsProvider';
import { ShortcutsHelpModal } from './components/ShortcutsHelpModal';
import { ThemeProvider } from './components/ThemeProvider';
import { ToastProvider, useToasts } from './components/ToastProvider';
import { ActionBar } from './features/browser/ActionBar';
import { DetailListView } from './features/browser/DetailListView';
import { ObjectModals, type ObjectModalState } from './features/browser/ObjectModals';
import { Sidebar } from './features/browser/Sidebar';
import { WorkspaceHeader } from './features/browser/WorkspaceHeader';
import { LightboxModal } from './features/gallery/LightboxModal';
import type { ObjectActionGates } from './features/gallery/MediaCard';
import { PicasaGalleryGrid } from './features/gallery/PicasaGalleryGrid';
import { PicasaPaginationBar } from './features/gallery/PicasaPaginationBar';
import { PicasaZoomSlider } from './features/gallery/PicasaZoomSlider';
import { clampCardWidth, DEFAULT_CARD_WIDTH } from './features/gallery/zoom';
import { getCapabilityGate } from './features/permissions/helpers';
import { PermissionsDrawer } from './features/permissions/PermissionsDrawer';
import { ProfileDrawer } from './features/profiles/ProfileDrawer';
import { UploadQueuePanel } from './features/uploads/UploadQueuePanel';
import { useUploadManager } from './features/uploads/useUploadManager';
import { useBrowserUrlState } from './hooks/useBrowserUrlState';
import { useWorkspaceShortcuts } from './hooks/useKeyboardShortcuts';

const EMPTY_SELECTION = new Set<string>();

function NavigatorWorkspace() {
  const queryClient = useQueryClient();
  const { pushToast } = useToasts();
  const { settings, updateSettings } = useSettings();

  const urlDefaults = useMemo(
    () => ({
      view: settings.defaultViewMode,
      per_page: settings.defaultPerPage,
    }),
    [settings.defaultPerPage, settings.defaultViewMode],
  );
  const [urlState, updateUrlState] = useBrowserUrlState(urlDefaults);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (settings.sidebarStartup === 'collapsed') return true;
    if (settings.sidebarStartup === 'expanded') return false;
    return settings.lastSidebarCollapsed;
  });
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [permissionsDrawerOpen, setPermissionsDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [cardWidth, setCardWidth] = useState<number>(() =>
    settings.rememberZoomWidth
      ? clampCardWidth(settings.savedCardWidth)
      : DEFAULT_CARD_WIDTH,
  );
  const [selectionState, setSelectionState] = useState<{
    scope: string;
    keys: Set<string>;
  }>(() => ({ scope: '', keys: new Set() }));
  const [focusState, setFocusState] = useState<{
    scope: string;
    key: string | null;
  }>(() => ({ scope: '', key: null }));
  const [modalState, setModalState] = useState<ObjectModalState>({ type: 'none' });
  const [dragActive, setDragActive] = useState(false);
  const [overridePerms, setOverridePerms] = useState<{
    scope: string;
    report: BucketPermissionReport;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const uploadMgr = useUploadManager();

  // Global 403 S3_ACCESS_DENIED interceptor
  useEffect(() => {
    return onAccessDenied(({ profileId, bucket, error }) => {
      if (profileId && bucket) {
        void queryClient.invalidateQueries({ queryKey: ['permissions', profileId, bucket] });
        void queryClient.invalidateQueries({ queryKey: ['objects', profileId, bucket] });
      }
      pushToast({
        variant: 'error',
        title: 'S3 Access Denied (403)',
        description: error.message,
        actionLabel: error.action ?? undefined,
      });
    });
  }, [pushToast, queryClient]);

  const capabilitiesQuery = useQuery({
    queryKey: ['system', 'capabilities'],
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiClient.GET('/api/v1/system/capabilities');
      return unwrapApiResult(res, 'Failed to fetch backend capabilities');
    },
  });

  const profilesQuery = useQuery({
    queryKey: ['profiles'],
    queryFn: async () => {
      const res = await apiClient.GET('/api/v1/profiles');
      return unwrapApiResult(res, 'Failed to load profiles');
    },
  });

  const profiles = useMemo(() => profilesQuery.data?.profiles ?? [], [profilesQuery.data]);
  const activeProfileId = useMemo(() => {
    if (urlState.profile && profiles.some((p) => p.id === urlState.profile)) {
      return urlState.profile;
    }
    return (
      profilesQuery.data?.default_profile_id ??
      profiles[0]?.id ??
      ''
    );
  }, [profiles, profilesQuery.data?.default_profile_id, urlState.profile]);

  const activeProfile = profiles.find((p) => p.id === activeProfileId);

  const bucketsQuery = useQuery({
    queryKey: ['buckets', activeProfileId],
    enabled: Boolean(activeProfileId),
    queryFn: async () => {
      const res = await apiClient.GET('/api/v1/profiles/{profile_id}/buckets', {
        params: { path: { profile_id: activeProfileId } },
      });
      return unwrapApiResult(res, 'Failed to list buckets');
    },
  });

  const activeBucket = useMemo(() => {
    if (urlState.bucket) return urlState.bucket;
    if (activeProfile?.default_bucket) return activeProfile.default_bucket;
    return bucketsQuery.data?.buckets?.[0]?.name ?? '';
  }, [activeProfile?.default_bucket, bucketsQuery.data?.buckets, urlState.bucket]);

  // Keep resolved defaults in URL cleanly without polluting history stack
  useEffect(() => {
    if (activeProfileId && activeProfileId !== urlState.profile) {
      updateUrlState({ profile: activeProfileId }, { replace: true });
    }
  }, [activeProfileId, updateUrlState, urlState.profile]);

  useEffect(() => {
    if (activeBucket && activeBucket !== urlState.bucket && !urlState.bucket) {
      updateUrlState({ bucket: activeBucket }, { replace: true });
    }
  }, [activeBucket, updateUrlState, urlState.bucket]);

  const objectsQuery = useQuery({
    queryKey: [
      'objects',
      activeProfileId,
      activeBucket,
      urlState.prefix,
      urlState.page,
      urlState.per_page,
      urlState.sort,
      urlState.order,
      urlState.search,
      urlState.media_type,
    ],
    enabled: Boolean(activeProfileId && activeBucket),
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/objects',
        {
          params: {
            path: { profile_id: activeProfileId, bucket: activeBucket },
            query: {
              prefix: urlState.prefix || undefined,
              page: urlState.page,
              per_page: urlState.per_page,
              sort: urlState.sort,
              order: urlState.order,
              search: urlState.search.trim() || undefined,
              media_type: urlState.media_type,
              include_folders: true,
            },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to load prefix listing');
    },
  });

  const effectivePrefix =
    objectsQuery.data?.effective_prefix ?? urlState.prefix ?? activeProfile?.root_prefix ?? '';

  const permissionsQuery = useQuery({
    queryKey: ['permissions', activeProfileId, activeBucket, effectivePrefix],
    enabled: Boolean(activeProfileId && activeBucket),
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/permissions',
        {
          params: {
            path: { profile_id: activeProfileId, bucket: activeBucket },
            query: { prefix: effectivePrefix || undefined },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to evaluate permissions');
    },
  });

  const permScope = `${activeProfileId}::${activeBucket}::${effectivePrefix}`;
  const activePermissions =
    (overridePerms?.scope === permScope ? overridePerms.report : null) ??
    permissionsQuery.data ??
    objectsQuery.data?.effective_permissions ??
    null;

  const gates: ObjectActionGates = useMemo(
    () => ({
      read: getCapabilityGate(activePermissions, 'read_object'),
      write: getCapabilityGate(activePermissions, 'write_object'),
      copy: getCapabilityGate(activePermissions, 'copy_object'),
      move: getCapabilityGate(activePermissions, 'rename_or_move'),
      delete: getCapabilityGate(activePermissions, 'delete_object'),
      readTags: getCapabilityGate(activePermissions, 'read_object_tags'),
      writeTags: getCapabilityGate(activePermissions, 'write_object_tags'),
      presignGet: getCapabilityGate(activePermissions, 'presign_get'),
    }),
    [activePermissions],
  );
  const presignPutGate = useMemo(
    () => getCapabilityGate(activePermissions, 'presign_put'),
    [activePermissions],
  );

  const selectionScope = `${activeProfileId}::${activeBucket}::${urlState.prefix}::${urlState.page}::${urlState.per_page}`;
  const selectedKeys =
    selectionState.scope === selectionScope ? selectionState.keys : EMPTY_SELECTION;
  const focusedKey = focusState.scope === selectionScope ? focusState.key : null;

  const setFocusedKey = useCallback(
    (key: string | null) => {
      setFocusState({ scope: selectionScope, key });
    },
    [selectionScope],
  );

  useEffect(() => {
    if (!focusedKey) return;
    const nodes = document.querySelectorAll<HTMLElement>('[data-item-key]');
    for (const el of nodes) {
      if (el.getAttribute('data-item-key') === focusedKey) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        break;
      }
    }
  }, [focusedKey]);

  const items = useMemo(() => objectsQuery.data?.items ?? [], [objectsQuery.data?.items]);
  const foldersInPrefix = useMemo(
    () => items.filter((i) => i.kind === 'folder'),
    [items],
  );
  const selectableObjects = useMemo(
    () => items.filter((i) => i.kind === 'object'),
    [items],
  );

  const activeLightboxItem: NavItem | null = useMemo(() => {
    if (!urlState.item) return null;
    const found = selectableObjects.find((i) => i.key === urlState.item);
    if (found) return found;
    return {
      kind: 'object',
      key: urlState.item,
      name: urlState.item.split('/').pop() || urlState.item,
      size: 0,
      media_kind: inferQuickMediaKind(urlState.item),
    };
  }, [selectableObjects, urlState.item]);

  const handleToggleSelect = useCallback(
    (key: string) => {
      setSelectionState((prev) => {
        const base = prev.scope === selectionScope ? prev.keys : EMPTY_SELECTION;
        const next = new Set(base);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return { scope: selectionScope, keys: next };
      });
    },
    [selectionScope],
  );

  const handleSelectProfile = useCallback(
    (profileId: string) => {
      const chosen = profiles.find((p) => p.id === profileId);
      updateUrlState({
        profile: profileId,
        bucket: chosen?.default_bucket ?? '',
        prefix: '',
        page: 1,
        item: '',
      });
    },
    [profiles, updateUrlState],
  );

  const handleSelectBucket = useCallback(
    (bucket: string) => {
      updateUrlState({
        bucket,
        prefix: '',
        page: 1,
        item: '',
      });
    },
    [updateUrlState],
  );

  const handleNavigatePrefix = useCallback(
    (prefix: string) => {
      updateUrlState({ prefix, page: 1, item: '' });
    },
    [updateUrlState],
  );

  const handleSidebarCollapsedChange = useCallback(
    (collapsed: boolean) => {
      setSidebarCollapsed(collapsed);
      updateSettings({ lastSidebarCollapsed: collapsed });
    },
    [updateSettings],
  );

  const handleCardWidthChange = useCallback(
    (nextWidth: number) => {
      const clamped = clampCardWidth(nextWidth);
      setCardWidth(clamped);
      if (settings.rememberZoomWidth) {
        updateSettings({ savedCardWidth: clamped });
      }
    },
    [settings.rememberZoomWidth, updateSettings],
  );

  const handleBatchDownload = useCallback(() => {
    for (const key of selectedKeys) {
      const a = document.createElement('a');
      a.href = buildDownloadUrl(activeProfileId, activeBucket, key);
      a.download = key.split('/').pop() || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }, [activeBucket, activeProfileId, selectedKeys]);

  const handleRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['objects', activeProfileId, activeBucket] });
    await queryClient.invalidateQueries({ queryKey: ['permissions', activeProfileId, activeBucket] });
    await queryClient.invalidateQueries({ queryKey: ['folder-cover', activeProfileId, activeBucket] });
  }, [activeBucket, activeProfileId, queryClient]);

  const parentPrefix = useMemo(() => {
    const trimmed = urlState.prefix.replace(/\/+$/, '');
    if (!trimmed) return '';
    const lastSlash = trimmed.lastIndexOf('/');
    return lastSlash >= 0 ? trimmed.slice(0, lastSlash + 1) : '';
  }, [urlState.prefix]);

  const selectedFirstItem = useMemo(() => {
    const firstKey = selectedKeys.values().next().value as string | undefined;
    return firstKey ? selectableObjects.find((i) => i.key === firstKey) : undefined;
  }, [selectableObjects, selectedKeys]);

  const overlayOpen = Boolean(
    activeLightboxItem ||
      settingsOpen ||
      shortcutsOpen ||
      modalState.type !== 'none' ||
      profileDrawerOpen ||
      permissionsDrawerOpen,
  );
  const textModalOpen = Boolean(
    modalState.type !== 'none' || profileDrawerOpen || permissionsDrawerOpen,
  );
  const topOverlayBlocksLowerEscape = settingsOpen || shortcutsOpen;

  useWorkspaceShortcuts({
    enabled: settings.enableKeyboardShortcuts,
    overlayOpen,
    textModalOpen,
    hasActiveBucket: Boolean(activeProfileId && activeBucket),
    viewMode: urlState.view,
    items,
    focusedKey,
    selectedCount: selectedKeys.size,
    canGoUp: Boolean(urlState.prefix),
    hasPrevPage: Boolean(objectsQuery.data?.pagination?.has_prev),
    hasNextPage: Boolean(objectsQuery.data?.pagination?.has_next),
    canWrite: !gates.write.isDenied,
    canDelete: !gates.delete.isDenied,
    gridElRef: gridRef,
    onToggleShortcuts: () => setShortcutsOpen((v) => !v),
    onToggleSettings: () => setSettingsOpen((v) => !v),
    onFocusSearch: () => searchInputRef.current?.focus(),
    onToggleSidebar: () => handleSidebarCollapsedChange(!sidebarCollapsed),
    onToggleViewMode: () =>
      updateUrlState({ view: urlState.view === 'gallery' ? 'list' : 'gallery' }),
    onRefresh: () => void handleRefresh(),
    onMediaFilterChange: (media_type) => updateUrlState({ media_type, page: 1 }),
    onTriggerUpload: () => uploadInputRef.current?.click(),
    onNewFolder: () => setModalState({ type: 'new-folder' }),
    onOpenProfiles: () => setProfileDrawerOpen(true),
    onOpenPermissions: () => setPermissionsDrawerOpen(true),
    onGoParent: () => handleNavigatePrefix(parentPrefix),
    onPrevPage: () => updateUrlState({ page: Math.max(1, urlState.page - 1) }),
    onNextPage: () => updateUrlState({ page: urlState.page + 1 }),
    onAdjustZoom: (delta) => handleCardWidthChange(cardWidth + delta),
    onFocusKey: setFocusedKey,
    onActivateItem: (item) => {
      if (item.kind === 'folder') {
        handleNavigatePrefix(item.key);
      } else {
        updateUrlState({ item: item.key });
      }
    },
    onToggleSelectKey: handleToggleSelect,
    onSelectAllPage: () =>
      setSelectionState({
        scope: selectionScope,
        keys: new Set(selectableObjects.map((i) => i.key)),
      }),
    onClearSelection: () =>
      setSelectionState({ scope: selectionScope, keys: new Set() }),
    onDeleteAction: (focusedItem) => {
      if (selectedKeys.size > 0) {
        setModalState({
          type: 'delete-objects',
          keys: Array.from(selectedKeys),
        });
      } else if (focusedItem) {
        if (focusedItem.kind === 'folder') {
          setModalState({ type: 'delete-prefix', prefix: focusedItem.key });
        } else {
          setModalState({ type: 'delete-objects', keys: [focusedItem.key] });
        }
      }
    },
  });

  const paginationBar = objectsQuery.data?.pagination ? (
    <PicasaPaginationBar
      pagination={objectsQuery.data.pagination}
      itemsCount={items.length}
      onPageChange={(page) => updateUrlState({ page })}
      onPerPageChange={(per_page) => updateUrlState({ per_page, page: 1 })}
    />
  ) : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        profiles={profiles}
        activeProfileId={activeProfileId}
        bucketsData={bucketsQuery.data}
        bucketsLoading={bucketsQuery.isLoading}
        activeBucket={activeBucket}
        effectivePrefix={effectivePrefix}
        foldersInPrefix={foldersInPrefix}
        permissions={activePermissions}
        capabilities={capabilitiesQuery.data}
        onToggleCollapse={() => handleSidebarCollapsedChange(true)}
        onSelectProfile={handleSelectProfile}
        onOpenManageProfiles={() => setProfileDrawerOpen(true)}
        onSelectBucket={handleSelectBucket}
        onSelectPrefix={handleNavigatePrefix}
        onOpenPermissions={() => setPermissionsDrawerOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <WorkspaceHeader
          sidebarCollapsed={sidebarCollapsed}
          breadcrumbs={objectsQuery.data?.breadcrumbs ?? []}
          searchValue={urlState.search}
          mediaFilter={urlState.media_type}
          sortField={urlState.sort}
          sortOrder={urlState.order}
          viewMode={urlState.view}
          refreshing={objectsQuery.isFetching}
          searchInputRef={searchInputRef}
          showShortcutHints={settings.showShortcutHints}
          onExpandSidebar={() => handleSidebarCollapsedChange(false)}
          onNavigatePrefix={handleNavigatePrefix}
          onSearchChange={(search) => updateUrlState({ search, page: 1 })}
          onMediaFilterChange={(media_type) => updateUrlState({ media_type, page: 1 })}
          onSortChange={(sort, order) => updateUrlState({ sort, order, page: 1 })}
          onViewModeChange={(view) => updateUrlState({ view })}
          onRefresh={() => void handleRefresh()}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />

        {/* Dropzone & Main Canvas */}
        <main
          className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
          onDragOver={(e) => {
            if (!activeProfileId || !activeBucket || gates.write.isDenied) return;
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setDragActive(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setDragActive(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (!activeProfileId || !activeBucket || gates.write.isDenied) return;
            if (e.dataTransfer.files.length > 0) {
              uploadMgr.enqueueFiles(
                activeProfileId,
                activeBucket,
                effectivePrefix,
                e.dataTransfer.files,
              );
            }
          }}
        >
          {dragActive && (
            <div className="pointer-events-none absolute inset-3 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-500 bg-sky-500/10 backdrop-blur-xs">
              <UploadCloud className="h-12 w-12 text-sky-500" />
              <p className="mt-2 text-sm font-semibold text-sky-700 dark:text-sky-300">
                Drop files to upload to s3://{activeBucket}/{effectivePrefix}
              </p>
            </div>
          )}

          {!activeProfileId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <HardDrive className="h-12 w-12 text-slate-300 dark:text-slate-700" />
              <h1 className="text-lg font-semibold">Welcome to Rust S3 Navigator</h1>
              <p className="max-w-md text-xs text-slate-500 dark:text-slate-400">
                Configure an S3 connection profile (AWS S3, MinIO, R2, Ceph, or public bucket) to
                begin browsing folders and media.
              </p>
              <button
                type="button"
                onClick={() => setProfileDrawerOpen(true)}
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Add S3 Profile
              </button>
            </div>
          ) : !activeBucket ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-slate-500 dark:text-slate-400">
              <FolderOpen className="h-10 w-10 opacity-60" />
              <p className="text-sm font-medium">Select or enter a bucket in the sidebar</p>
            </div>
          ) : (
            <>
              <ActionBar
                selectedCount={selectedKeys.size}
                totalSelectableCount={selectableObjects.length}
                gates={gates}
                uploadInputRef={uploadInputRef}
                onUploadFiles={(files) =>
                  uploadMgr.enqueueFiles(activeProfileId, activeBucket, effectivePrefix, files)
                }
                onNewFolder={() => setModalState({ type: 'new-folder' })}
                onSelectAllPage={() =>
                  setSelectionState({
                    scope: selectionScope,
                    keys: new Set(selectableObjects.map((i) => i.key)),
                  })
                }
                onClearSelection={() =>
                  setSelectionState({ scope: selectionScope, keys: new Set() })
                }
                onBatchDownload={handleBatchDownload}
                onBatchMove={() => {
                  if (selectedFirstItem) setModalState({ type: 'move', item: selectedFirstItem });
                }}
                onBatchCopy={() => {
                  if (selectedFirstItem) setModalState({ type: 'copy', item: selectedFirstItem });
                }}
                onBatchDelete={() =>
                  setModalState({
                    type: 'delete-objects',
                    keys: Array.from(selectedKeys),
                  })
                }
              />

              <div className="thin-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
                {objectsQuery.isLoading ? (
                  <div className="flex items-center justify-center py-20 text-sm text-slate-500">
                    <Loader2 className="mr-2 h-5 w-5 animate-spin text-sky-500" />
                    Loading s3://{activeBucket}/{effectivePrefix}…
                  </div>
                ) : objectsQuery.isError ? (
                  <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-5 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                    <div className="flex items-center gap-2 font-semibold">
                      <ShieldAlert className="h-4 w-4 text-rose-600" />
                      Failed to load listing
                    </div>
                    <p className="mt-1.5">{toApiError(objectsQuery.error).message}</p>
                  </div>
                ) : (
                  <>
                    {objectsQuery.data?.pagination?.warning && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                        {objectsQuery.data.pagination.warning}
                      </div>
                    )}

                    {settings.paginationPosition === 'top' && paginationBar}

                    {items.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 py-16 text-center dark:border-slate-800">
                        <FolderOpen className="h-10 w-10 text-slate-300 dark:text-slate-700" />
                        <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                          No matching items in this prefix
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Drop files here to upload, create a folder, or clear your filters.
                        </p>
                      </div>
                    ) : urlState.view === 'gallery' ? (
                      <PicasaGalleryGrid
                        profileId={activeProfileId}
                        bucket={activeBucket}
                        items={items}
                        cardWidth={cardWidth}
                        selectedKeys={selectedKeys}
                        focusedKey={focusedKey}
                        thumbnailFit={settings.thumbnailFit}
                        showFolderCovers={settings.showFolderCovers}
                        gridRef={gridRef}
                        gates={gates}
                        onToggleSelect={handleToggleSelect}
                        onOpenFolder={handleNavigatePrefix}
                        onDeletePrefix={(prefix) =>
                          setModalState({ type: 'delete-prefix', prefix })
                        }
                        onOpenPreview={(item) => updateUrlState({ item: item.key })}
                        onOpenTags={(item) => setModalState({ type: 'tags', item })}
                        onOpenCopy={(item) => setModalState({ type: 'copy', item })}
                        onOpenMove={(item) => setModalState({ type: 'move', item })}
                        onOpenPresign={(item) => setModalState({ type: 'presign', item })}
                        onOpenDelete={(item) =>
                          setModalState({ type: 'delete-objects', keys: [item.key] })
                        }
                      />
                    ) : (
                      <DetailListView
                        profileId={activeProfileId}
                        bucket={activeBucket}
                        items={items}
                        selectedKeys={selectedKeys}
                        focusedKey={focusedKey}
                        gates={gates}
                        onToggleSelect={handleToggleSelect}
                        onOpenFolder={handleNavigatePrefix}
                        onDeletePrefix={(prefix) =>
                          setModalState({ type: 'delete-prefix', prefix })
                        }
                        onOpenPreview={(item) => updateUrlState({ item: item.key })}
                        onOpenTags={(item) => setModalState({ type: 'tags', item })}
                        onOpenCopy={(item) => setModalState({ type: 'copy', item })}
                        onOpenMove={(item) => setModalState({ type: 'move', item })}
                        onOpenPresign={(item) => setModalState({ type: 'presign', item })}
                        onOpenDelete={(item) =>
                          setModalState({ type: 'delete-objects', keys: [item.key] })
                        }
                      />
                    )}

                    {settings.paginationPosition === 'bottom' && paginationBar}
                  </>
                )}
              </div>

              {/* Picasa Bottom Gallery Status Bar */}
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    s3://{activeBucket}/{effectivePrefix}
                  </span>
                  {settings.showShortcutHints && (
                    <span className="hidden items-center gap-2 text-[11px] text-slate-400 md:inline-flex">
                      <button
                        type="button"
                        onClick={() => setShortcutsOpen(true)}
                        className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <kbd className="rounded border border-slate-300 bg-slate-50 px-1 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-800">
                          ?
                        </kbd>
                        <span>Shortcuts</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <kbd className="rounded border border-slate-300 bg-slate-50 px-1 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-800">
                          ,
                        </kbd>
                        <span>Settings</span>
                      </button>
                    </span>
                  )}
                </div>

                {urlState.view === 'gallery' && (
                  <PicasaZoomSlider value={cardWidth} onChange={handleCardWidthChange} />
                )}
              </footer>
            </>
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <ProfileDrawer
        open={profileDrawerOpen}
        profiles={profiles}
        activeProfileId={activeProfileId}
        disableEscape={topOverlayBlocksLowerEscape}
        onClose={() => setProfileDrawerOpen(false)}
        onSelectProfile={handleSelectProfile}
      />

      <PermissionsDrawer
        open={permissionsDrawerOpen}
        profileId={activeProfileId}
        bucket={activeBucket}
        effectivePrefix={effectivePrefix}
        report={activePermissions}
        disableEscape={topOverlayBlocksLowerEscape}
        onClose={() => setPermissionsDrawerOpen(false)}
        onUpdatedReport={(report) => setOverridePerms({ scope: permScope, report })}
      />

      <ObjectModals
        profileId={activeProfileId}
        bucket={activeBucket}
        effectivePrefix={effectivePrefix}
        modal={modalState}
        canWriteTags={!gates.writeTags.isDenied}
        canPresignPut={!presignPutGate.isDenied}
        disableEscape={topOverlayBlocksLowerEscape}
        onClose={() => setModalState({ type: 'none' })}
        onDeletedKeys={(deleted) => {
          setSelectionState((prev) => {
            const base = prev.scope === selectionScope ? prev.keys : EMPTY_SELECTION;
            const next = new Set(base);
            for (const k of deleted) next.delete(k);
            return { scope: selectionScope, keys: next };
          });
          if (urlState.item && deleted.includes(urlState.item)) {
            updateUrlState({ item: '' });
          }
        }}
      />

      <LightboxModal
        profileId={activeProfileId}
        bucket={activeBucket}
        activeItem={activeLightboxItem}
        pageMediaItems={selectableObjects}
        gates={gates}
        permissions={activePermissions}
        shortcutsSuppressed={
          settingsOpen || shortcutsOpen || modalState.type !== 'none'
        }
        onSelectItem={(item) => updateUrlState({ item: item.key })}
        onClose={() => updateUrlState({ item: '' })}
        onOpenTags={(item) => setModalState({ type: 'tags', item })}
        onOpenPresign={(item) => setModalState({ type: 'presign', item })}
      />

      <SettingsMenu
        open={settingsOpen}
        suppressEscape={shortcutsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <ShortcutsHelpModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <UploadQueuePanel
        tasks={uploadMgr.tasks}
        onCancel={uploadMgr.cancelTask}
        onRetry={uploadMgr.retryTask}
        onClearDone={uploadMgr.dismissCompleted}
      />
    </div>
  );
}

function inferQuickMediaKind(key: string): NavItem['media_kind'] {
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp', 'tif', 'tiff', 'svg'].includes(ext)) {
    return 'image';
  }
  if (['mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'ts', 'm2ts', 'ogv'].includes(ext)) {
    return 'video';
  }
  if (['mp3', 'flac', 'wav', 'aac', 'm4a', 'ogg', 'opus'].includes(ext)) {
    return 'audio';
  }
  return 'other';
}

export function App() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <ToastProvider>
          <NavigatorWorkspace />
        </ToastProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}

export default App;
