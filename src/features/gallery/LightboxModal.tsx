import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  File as FileIcon,
  Film,
  Info,
  Link2,
  Maximize2,
  Music,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  apiClient,
  buildDownloadUrl,
  buildPreviewUrl,
  buildThumbnailUrl,
  buildVideoStreamUrl,
  unwrapApiResult,
  type BucketPermissionReport,
  type NavItem,
} from '../../api/client';
import { formatBytes, formatDate } from '../../components/format';
import { useSettings } from '../../components/SettingsProvider';
import { isEditableTarget } from '../../hooks/useKeyboardShortcuts';
import { badgeStyle } from '../permissions/helpers';
import type { ObjectActionGates } from './MediaCard';

interface LightboxModalProps {
  profileId: string;
  bucket: string;
  activeItem: NavItem | null;
  pageMediaItems: NavItem[];
  gates: ObjectActionGates;
  permissions?: BucketPermissionReport | null;
  shortcutsSuppressed?: boolean;
  onSelectItem: (item: NavItem) => void;
  onClose: () => void;
  onOpenTags: (item: NavItem) => void;
  onOpenPresign: (item: NavItem) => void;
}

export function LightboxModal(props: LightboxModalProps) {
  if (!props.activeItem) return null;
  return (
    <LightboxSession
      {...props}
      activeItem={props.activeItem}
    />
  );
}

function LightboxSession(
  props: Omit<LightboxModalProps, 'activeItem'> & { activeItem: NavItem },
) {
  const { settings } = useSettings();
  const [preservedZoom, setPreservedZoom] = useState(1);
  const [filmstripOverride, setFilmstripOverride] = useState<boolean | null>(null);

  const showFilmstrip =
    props.pageMediaItems.length > 1 &&
    (filmstripOverride ?? settings.lightboxFilmstrip === 'auto');

  const handleToggleFilmstrip = useCallback(() => {
    setFilmstripOverride((prev) => {
      const current = prev ?? settings.lightboxFilmstrip === 'auto';
      return !current;
    });
  }, [settings.lightboxFilmstrip]);

  return (
    <LightboxContent
      key={props.activeItem.key}
      {...props}
      initialZoom={preservedZoom}
      showFilmstrip={showFilmstrip}
      onZoomChange={setPreservedZoom}
      onToggleFilmstrip={handleToggleFilmstrip}
    />
  );
}

interface LightboxContentProps
  extends Omit<LightboxModalProps, 'activeItem'> {
  activeItem: NavItem;
  initialZoom: number;
  showFilmstrip: boolean;
  onZoomChange: (zoom: number) => void;
  onToggleFilmstrip: () => void;
}

function LightboxContent({
  profileId,
  bucket,
  activeItem,
  pageMediaItems,
  gates,
  permissions,
  shortcutsSuppressed = false,
  initialZoom,
  showFilmstrip,
  onZoomChange,
  onToggleFilmstrip,
  onSelectItem,
  onClose,
  onOpenTags,
  onOpenPresign,
}: LightboxContentProps) {
  const { settings, updateSettings } = useSettings();

  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => {
    if (settings.inspectorOnNavigate === 'always_show') return true;
    if (settings.inspectorOnNavigate === 'always_hide') return false;
    return settings.lastInspectorOpen;
  });
  const [includeGps, setIncludeGps] = useState<boolean>(
    () => settings.includeExifGpsByDefault,
  );
  const [zoom, setZoom] = useState<number>(() =>
    settings.imageZoomOnNavigate === 'keep' ? initialZoom : 1,
  );
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0 });
  const activeThumbRef = useRef<HTMLButtonElement>(null);

  const activeKey = activeItem.key;
  const currentIdx = pageMediaItems.findIndex((i) => i.key === activeKey);

  const toggleInspector = useCallback(() => {
    const next = !inspectorOpen;
    setInspectorOpen(next);
    updateSettings({ lastInspectorOpen: next });
  }, [inspectorOpen, updateSettings]);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      setZoom(nextZoom);
      onZoomChange(nextZoom);
    },
    [onZoomChange],
  );

  useEffect(() => {
    activeThumbRef.current?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: 'smooth',
    });
  }, [activeKey]);

  const previewUrl = buildPreviewUrl(profileId, bucket, activeItem.key);
  const downloadUrl = buildDownloadUrl(profileId, bucket, activeItem.key);
  const streamUrl = buildVideoStreamUrl(profileId, bucket, activeItem.key);
  const posterUrl = buildThumbnailUrl(profileId, bucket, activeItem.key, 'lg');

  useEffect(() => {
    if (!activeItem || shortcutsSuppressed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;

      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (!settings.enableKeyboardShortcuts) return;

      const hasMod = e.ctrlKey || e.metaKey || e.altKey;
      if (hasMod) return;

      const lower = e.key.toLowerCase();

      if (e.shiftKey) {
        if (lower === 'f' && pageMediaItems.length > 1) {
          e.preventDefault();
          onToggleFilmstrip();
        } else if (lower === 't' && !gates.readTags.isDenied) {
          e.preventDefault();
          onOpenTags(activeItem);
        } else if (lower === 's' && !gates.presignGet.isDenied) {
          e.preventDefault();
          onOpenPresign(activeItem);
        }
        return;
      }

      if (e.key === 'ArrowLeft' && currentIdx > 0) {
        e.preventDefault();
        onSelectItem(pageMediaItems[currentIdx - 1]);
      } else if (
        e.key === 'ArrowRight' &&
        currentIdx >= 0 &&
        currentIdx < pageMediaItems.length - 1
      ) {
        e.preventDefault();
        onSelectItem(pageMediaItems[currentIdx + 1]);
      } else if (e.key === 'Home' && pageMediaItems.length > 0) {
        e.preventDefault();
        onSelectItem(pageMediaItems[0]);
      } else if (e.key === 'End' && pageMediaItems.length > 0) {
        e.preventDefault();
        onSelectItem(pageMediaItems[pageMediaItems.length - 1]);
      } else if (lower === 'i') {
        e.preventDefault();
        toggleInspector();
      } else if (lower === 'd' && !gates.read.isDenied) {
        e.preventDefault();
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = activeItem.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else if ((e.key === '+' || e.key === '=') && activeItem.media_kind === 'image') {
        applyZoom(Math.min(5, Number((zoom * 1.25).toFixed(2))));
      } else if (e.key === '-' && activeItem.media_kind === 'image') {
        applyZoom(Math.max(0.25, Number((zoom / 1.25).toFixed(2))));
      } else if (e.key === '0' && activeItem.media_kind === 'image') {
        applyZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeItem,
    applyZoom,
    currentIdx,
    downloadUrl,
    gates.presignGet.isDenied,
    gates.read.isDenied,
    gates.readTags.isDenied,
    onClose,
    onOpenPresign,
    onOpenTags,
    onSelectItem,
    onToggleFilmstrip,
    pageMediaItems,
    settings.enableKeyboardShortcuts,
    shortcutsSuppressed,
    toggleInspector,
    zoom,
  ]);

  const mediaMetaQuery = useQuery({
    queryKey: ['media-meta', profileId, bucket, activeKey, includeGps],
    enabled: Boolean(profileId && bucket && inspectorOpen),
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/media/metadata',
        {
          params: {
            path: { profile_id: profileId, bucket },
            query: { key: activeKey, include_gps: includeGps },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to fetch media metadata');
    },
  });

  const objMetaQuery = useQuery({
    queryKey: ['object-meta', profileId, bucket, activeKey],
    enabled: Boolean(profileId && bucket && inspectorOpen),
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/metadata',
        {
          params: {
            path: { profile_id: profileId, bucket },
            query: { key: activeKey },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to fetch S3 metadata');
    },
  });

  const tagsQuery = useQuery({
    queryKey: ['object-tags', profileId, bucket, activeKey],
    enabled: Boolean(profileId && bucket && inspectorOpen && !gates.readTags.isDenied),
    queryFn: async () => {
      const res = await apiClient.GET(
        '/api/v1/profiles/{profile_id}/buckets/{bucket}/object/tags',
        {
          params: {
            path: { profile_id: profileId, bucket },
            query: { key: activeKey },
          },
        },
      );
      return unwrapApiResult(res, 'Failed to fetch tags');
    },
  });

  const mediaMeta = mediaMetaQuery.data;
  const exif = mediaMeta?.exif;
  const summaryBadge = badgeStyle(permissions?.summary_badge);
  const hints = settings.showShortcutHints;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview: ${activeItem.name}`}
      data-testid="lightbox-modal"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-slate-100"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-2.5">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{activeItem.name}</div>
          <div className="truncate font-mono text-[11px] text-slate-400">
            s3://{bucket}/{activeItem.key}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {activeItem.media_kind === 'image' && (
            <div className="mr-1 hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-1.5 py-0.5 sm:inline-flex">
              <button
                type="button"
                aria-label="Zoom out"
                title={hints ? 'Zoom out (-)' : 'Zoom out'}
                onClick={() => applyZoom(Math.max(0.25, Number((zoom / 1.25).toFixed(2))))}
                className="rounded p-1 text-slate-300 hover:bg-slate-800"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="w-12 text-center font-mono text-xs">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                title={hints ? 'Zoom in (+)' : 'Zoom in'}
                onClick={() => applyZoom(Math.min(5, Number((zoom * 1.25).toFixed(2))))}
                className="rounded p-1 text-slate-300 hover:bg-slate-800"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Fit to screen"
                title={hints ? 'Reset zoom (0)' : 'Reset zoom'}
                onClick={() => {
                  applyZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="rounded p-1 text-slate-300 hover:bg-slate-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <a
            href={gates.read.isDenied ? undefined : downloadUrl}
            aria-disabled={gates.read.isDenied}
            title={
              gates.read.isDenied
                ? gates.read.tooltip
                : hints
                  ? 'Download object (D)'
                  : 'Download object'
            }
            onClick={(e) => {
              if (gates.read.isDenied) e.preventDefault();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </a>

          <button
            type="button"
            disabled={gates.presignGet.isDenied}
            aria-disabled={gates.presignGet.isDenied}
            title={
              gates.presignGet.isDenied
                ? gates.presignGet.tooltip
                : hints
                  ? 'Presign URL (Shift+S)'
                  : 'Presign URL'
            }
            onClick={() => onOpenPresign(activeItem)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-800 disabled:opacity-45"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Presign</span>
          </button>

          {pageMediaItems.length > 1 && (
            <button
              type="button"
              onClick={onToggleFilmstrip}
              aria-pressed={showFilmstrip}
              title={hints ? 'Toggle Filmstrip (Shift+F)' : 'Toggle Filmstrip'}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                showFilmstrip
                  ? 'border-sky-500 bg-sky-600/20 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Filmstrip</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleInspector}
            aria-pressed={inspectorOpen}
            title={hints ? 'Toggle Inspector Panel (I)' : 'Toggle Inspector Panel'}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              inspectorOpen
                ? 'border-sky-500 bg-sky-600/20 text-sky-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Info className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Inspector</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close lightbox"
            title={hints ? 'Close (Esc)' : 'Close'}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Content Stage + Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Stage */}
        <div
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-slate-950 p-4"
          onWheel={(e) => {
            if (activeItem.media_kind !== 'image') return;
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
            applyZoom(Math.min(5, Math.max(0.25, Number((zoom * factor).toFixed(2)))));
          }}
          onMouseDown={(e) => {
            if (activeItem.media_kind !== 'image' || zoom <= 1) return;
            setDragging(true);
            dragOrigin.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
          }}
          onMouseMove={(e) => {
            if (!dragging) return;
            setPan({
              x: e.clientX - dragOrigin.current.x,
              y: e.clientY - dragOrigin.current.y,
            });
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
        >
          {currentIdx > 0 && (
            <button
              type="button"
              aria-label="Previous item"
              title={hints ? 'Previous (←)' : 'Previous'}
              onClick={() => onSelectItem(pageMediaItems[currentIdx - 1])}
              className="absolute left-3 z-10 rounded-full bg-slate-900/70 p-2 text-white hover:bg-slate-800"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}

          {activeItem.media_kind === 'image' ? (
            <img
              src={previewUrl}
              alt={activeItem.name}
              draggable={false}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'default',
              }}
              className="max-h-full max-w-full select-none object-contain transition-transform duration-75"
            />
          ) : activeItem.media_kind === 'video' ? (
            <video
              key={activeItem.key}
              controls
              playsInline
              preload="metadata"
              poster={posterUrl}
              src={streamUrl}
              className="max-h-full max-w-full rounded-lg bg-black shadow-2xl"
            />
          ) : activeItem.media_kind === 'audio' ? (
            <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-8">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-violet-500/20 text-violet-400">
                <Music className="h-10 w-10" />
              </div>
              <div className="text-center text-sm font-medium">{activeItem.name}</div>
              <audio controls src={previewUrl} className="w-full" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 text-slate-400">
              <FileIcon className="h-16 w-16" />
              <div className="text-sm font-medium text-slate-200">{activeItem.name}</div>
              <div className="text-xs">{formatBytes(activeItem.size)}</div>
            </div>
          )}

          {currentIdx >= 0 && currentIdx < pageMediaItems.length - 1 && (
            <button
              type="button"
              aria-label="Next item"
              title={hints ? 'Next (→)' : 'Next'}
              onClick={() => onSelectItem(pageMediaItems[currentIdx + 1])}
              className="absolute right-3 z-10 rounded-full bg-slate-900/70 p-2 text-white hover:bg-slate-800"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          )}
        </div>

        {/* Inspector Side Panel */}
        {inspectorOpen && (
          <aside
            data-testid="lightbox-inspector"
            className="thin-scrollbar w-80 shrink-0 overflow-y-auto border-l border-slate-800 bg-slate-900/90 p-4 text-xs"
          >
            <div className="space-y-5">
              {/* Media & EXIF */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
                    <Camera className="h-3.5 w-3.5" />
                    Media & EXIF
                  </h3>
                  {mediaMeta?.orientation && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      Orient {mediaMeta.orientation}
                    </span>
                  )}
                </div>

                {mediaMeta ? (
                  <dl className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                    {mediaMeta.width && mediaMeta.height && (
                      <MetaRow label="Dimensions" value={`${mediaMeta.width} × ${mediaMeta.height}`} />
                    )}
                    {mediaMeta.format && <MetaRow label="Format" value={mediaMeta.format.toUpperCase()} />}
                    {exif?.camera_make && <MetaRow label="Make" value={exif.camera_make} />}
                    {exif?.camera_model && <MetaRow label="Model" value={exif.camera_model} />}
                    {exif?.lens_model && <MetaRow label="Lens" value={exif.lens_model} />}
                    {exif?.taken_at && <MetaRow label="Captured" value={exif.taken_at} />}
                    {exif?.aperture && <MetaRow label="Aperture" value={exif.aperture} />}
                    {exif?.shutter_speed && <MetaRow label="Shutter" value={exif.shutter_speed} />}
                    {exif?.iso && <MetaRow label="ISO" value={String(exif.iso)} />}
                    {exif?.focal_length_mm && (
                      <MetaRow label="Focal" value={`${exif.focal_length_mm} mm`} />
                    )}
                    {includeGps && exif?.gps_latitude != null && exif?.gps_longitude != null && (
                      <MetaRow
                        label="GPS"
                        value={`${exif.gps_latitude.toFixed(5)}, ${exif.gps_longitude.toFixed(5)}`}
                      />
                    )}
                    {mediaMeta.video && (
                      <>
                        {mediaMeta.video.video_codec && (
                          <MetaRow label="Video Codec" value={mediaMeta.video.video_codec} />
                        )}
                        {mediaMeta.video.audio_codec && (
                          <MetaRow label="Audio Codec" value={mediaMeta.video.audio_codec} />
                        )}
                        {mediaMeta.video.duration_secs != null && (
                          <MetaRow
                            label="Duration"
                            value={`${mediaMeta.video.duration_secs.toFixed(1)}s`}
                          />
                        )}
                      </>
                    )}
                  </dl>
                ) : (
                  <div className="text-slate-400">
                    {mediaMetaQuery.isLoading ? 'Inspecting media headers…' : 'No extra media metadata'}
                  </div>
                )}

                {activeItem.media_kind === 'image' && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={includeGps}
                      onChange={(e) => setIncludeGps(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-950 text-sky-500"
                    />
                    <span>Include EXIF GPS coordinates</span>
                  </label>
                )}
              </section>

              {/* S3 Object Details */}
              <section className="space-y-2">
                <h3 className="font-semibold uppercase tracking-wider text-slate-400">
                  S3 Object Metadata
                </h3>
                <dl className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                  <MetaRow label="Size" value={formatBytes(objMetaQuery.data?.size ?? activeItem.size)} />
                  <MetaRow
                    label="Content-Type"
                    value={objMetaQuery.data?.content_type ?? activeItem.content_type ?? '—'}
                  />
                  <MetaRow
                    label="ETag"
                    value={objMetaQuery.data?.etag ?? activeItem.etag ?? '—'}
                    mono
                  />
                  <MetaRow
                    label="Modified"
                    value={formatDate(objMetaQuery.data?.last_modified ?? activeItem.last_modified)}
                  />
                  {objMetaQuery.data?.storage_class && (
                    <MetaRow label="Storage" value={objMetaQuery.data.storage_class} />
                  )}
                </dl>
              </section>

              {/* Tags */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
                    <Tag className="h-3.5 w-3.5" />
                    Object Tags
                  </h3>
                  <button
                    type="button"
                    disabled={gates.writeTags.isDenied}
                    aria-disabled={gates.writeTags.isDenied}
                    title={
                      gates.writeTags.isDenied
                        ? gates.writeTags.tooltip
                        : hints
                          ? 'Edit Tags (Shift+T)'
                          : 'Edit Tags'
                    }
                    onClick={() => onOpenTags(activeItem)}
                    className="text-sky-400 hover:underline disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Edit Tags
                  </button>
                </div>
                {tagsQuery.data?.tags && tagsQuery.data.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {tagsQuery.data.tags.map((t, idx) => (
                      <span
                        key={idx}
                        className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-200"
                      >
                        {t.key}={t.value}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500">No tags attached.</p>
                )}
              </section>

              {/* Permissions Summary */}
              <section className="space-y-1.5">
                <h3 className="font-semibold uppercase tracking-wider text-slate-400">
                  Permissions
                </h3>
                <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${summaryBadge.classes}`}>
                  {summaryBadge.label}
                </span>
              </section>
            </div>
          </aside>
        )}
      </div>

      {/* Classic Picasa Bottom Filmstrip */}
      {showFilmstrip && (
        <div
          data-testid="lightbox-filmstrip"
          className="thin-scrollbar flex items-center gap-2 overflow-x-auto border-t border-slate-800 bg-slate-950/90 px-4 py-2.5"
        >
          {pageMediaItems.map((item) => {
            const isActive = item.key === activeItem.key;
            const thumb =
              item.media_kind === 'image' || item.media_kind === 'video'
                ? buildThumbnailUrl(profileId, bucket, item.key, 'sm')
                : null;
            return (
              <button
                key={item.key}
                ref={isActive ? activeThumbRef : undefined}
                type="button"
                onClick={() => onSelectItem(item)}
                title={item.name}
                aria-label={`Filmstrip: ${item.name}`}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                  isActive
                    ? 'border-sky-400 scale-105 shadow-md'
                    : 'border-transparent opacity-60 hover:opacity-100'
                }`}
              >
                {thumb ? (
                  <img
                    src={thumb}
                    alt={item.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-800 text-[10px] text-slate-400">
                    {item.name}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MetaRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <dt className="shrink-0 text-slate-400">{label}</dt>
      <dd
        className={`truncate text-right text-slate-200 ${mono ? 'font-mono text-[11px]' : ''}`}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}
