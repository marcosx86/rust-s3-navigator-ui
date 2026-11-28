import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  File as FileIcon,
  Film,
  Link2,
  MoreVertical,
  Move,
  Music,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  buildDownloadUrl,
  buildThumbnailUrl,
  type NavItem,
  type ThumbSize,
} from '../../api/client';
import { formatBytes } from '../../components/format';
import type { ThumbnailFitMode } from '../../components/SettingsProvider';
import type { CapabilityGate } from '../permissions/helpers';

export interface ObjectActionGates {
  read: CapabilityGate;
  write: CapabilityGate;
  copy: CapabilityGate;
  move: CapabilityGate;
  delete: CapabilityGate;
  readTags: CapabilityGate;
  writeTags: CapabilityGate;
  presignGet: CapabilityGate;
}

interface MediaCardProps {
  profileId: string;
  bucket: string;
  item: NavItem;
  thumbSize: ThumbSize;
  thumbnailFit?: ThumbnailFitMode;
  focused?: boolean;
  selected: boolean;
  selectionActive: boolean;
  gates: ObjectActionGates;
  onToggleSelect: (key: string) => void;
  onOpenPreview: (item: NavItem) => void;
  onOpenTags: (item: NavItem) => void;
  onOpenCopy: (item: NavItem) => void;
  onOpenMove: (item: NavItem) => void;
  onOpenPresign: (item: NavItem) => void;
  onOpenDelete: (item: NavItem) => void;
}

export function MediaCard({
  profileId,
  bucket,
  item,
  thumbSize,
  thumbnailFit = 'cover',
  focused = false,
  selected,
  selectionActive,
  gates,
  onToggleSelect,
  onOpenPreview,
  onOpenTags,
  onOpenCopy,
  onOpenMove,
  onOpenPresign,
  onOpenDelete,
}: MediaCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [thumbStatus, setThumbStatus] = useState<{
    url: string;
    loaded: boolean;
    failed: boolean;
  }>({ url: '', loaded: false, failed: false });
  const [menuOpen, setMenuOpen] = useState(false);

  const isThumbCapable = item.media_kind === 'image' || item.media_kind === 'video';
  const thumbUrl = isThumbCapable
    ? buildThumbnailUrl(profileId, bucket, item.key, thumbSize)
    : null;
  const loaded = Boolean(thumbUrl && thumbStatus.url === thumbUrl && thumbStatus.loaded);
  const thumbFailed = Boolean(thumbUrl && thumbStatus.url === thumbUrl && thumbStatus.failed);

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
      { rootMargin: '250px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  return (
    <div
      ref={cardRef}
      data-testid={`media-card-${item.key}`}
      data-item-key={item.key}
      data-focused={focused ? 'true' : undefined}
      className={`group relative flex flex-col rounded-xl border bg-white shadow-2xs transition-all dark:bg-slate-900 ${
        selected
          ? 'border-sky-500 ring-2 ring-sky-500/30 dark:border-sky-400'
          : focused
            ? 'border-sky-500 ring-2 ring-sky-500 ring-offset-2 dark:border-sky-400 dark:ring-offset-slate-950'
            : 'border-slate-200 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:hover:border-slate-700'
      }`}
    >
      {/* Thumbnail Stage */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-xl bg-slate-100 dark:bg-slate-950">
        <button
          type="button"
          onClick={() => onOpenPreview(item)}
          className="block h-full w-full text-left focus:outline-none"
          title={`Preview ${item.name}`}
        >
          {isThumbCapable && visible && thumbUrl && !thumbFailed && !gates.read.isDenied ? (
            <img
              key={thumbUrl}
              src={thumbUrl}
              alt={item.name}
              loading="lazy"
              onLoad={() =>
                setThumbStatus({ url: thumbUrl, loaded: true, failed: false })
              }
              onError={() =>
                setThumbStatus({ url: thumbUrl, loaded: false, failed: true })
              }
              className={`h-full w-full transition-all duration-300 group-hover:scale-105 ${
                thumbnailFit === 'contain' ? 'object-contain p-1' : 'object-cover'
              } ${
                loaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : (
            <FallbackGlyph kind={item.media_kind} />
          )}
        </button>

        {/* Media Badge */}
        {item.media_kind !== 'other' && (
          <span className="pointer-events-none absolute left-2 bottom-2 inline-flex items-center gap-1 rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-xs">
            {item.media_kind === 'video' && <Film className="h-3 w-3 text-sky-400" />}
            {item.media_kind === 'audio' && <Music className="h-3 w-3 text-violet-400" />}
            {item.media_kind}
          </span>
        )}

        {/* Select Checkbox */}
        <button
          type="button"
          aria-label={selected ? `Deselect ${item.name}` : `Select ${item.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(item.key);
          }}
          className={`absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded border text-white transition-all ${
            selected
              ? 'border-sky-500 bg-sky-600 opacity-100'
              : selectionActive
                ? 'border-white/80 bg-slate-900/50 opacity-100'
                : 'border-white/80 bg-slate-900/50 opacity-0 group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          {selected && <Check className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Footer Info & Context Menu */}
      <div className="relative flex items-center justify-between gap-1.5 px-2.5 py-2 text-xs">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpenPreview(item)}
            className="block w-full truncate text-left font-medium text-slate-800 hover:text-sky-600 dark:text-slate-100 dark:hover:text-sky-400"
            title={item.key}
          >
            {item.name}
          </button>
          <div className="text-[11px] text-slate-400 dark:text-slate-500">
            {formatBytes(item.size)}
          </div>
        </div>

        <button
          type="button"
          aria-label={`Actions for ${item.name}`}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute bottom-10 right-2 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <MenuAction
              icon={<ExternalLink className="h-3.5 w-3.5" />}
              label="Preview"
              gate={gates.read}
              onClick={() => {
                setMenuOpen(false);
                onOpenPreview(item);
              }}
            />
            <a
              href={
                gates.read.isDenied
                  ? undefined
                  : buildDownloadUrl(profileId, bucket, item.key)
              }
              aria-disabled={gates.read.isDenied}
              title={gates.read.isDenied ? gates.read.tooltip : 'Download object'}
              onClick={(e) => {
                if (gates.read.isDenied) e.preventDefault();
                setMenuOpen(false);
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs ${
                gates.read.isDenied
                  ? 'cursor-not-allowed text-slate-400 opacity-50'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
            <MenuAction
              icon={<Tag className="h-3.5 w-3.5" />}
              label="Tags"
              gate={gates.readTags}
              onClick={() => {
                setMenuOpen(false);
                onOpenTags(item);
              }}
            />
            <MenuAction
              icon={<Move className="h-3.5 w-3.5" />}
              label="Rename / Move"
              gate={gates.move}
              onClick={() => {
                setMenuOpen(false);
                onOpenMove(item);
              }}
            />
            <MenuAction
              icon={<Copy className="h-3.5 w-3.5" />}
              label="Copy"
              gate={gates.copy}
              onClick={() => {
                setMenuOpen(false);
                onOpenCopy(item);
              }}
            />
            <MenuAction
              icon={<Link2 className="h-3.5 w-3.5" />}
              label="Presign URL"
              gate={gates.presignGet}
              onClick={() => {
                setMenuOpen(false);
                onOpenPresign(item);
              }}
            />
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            <MenuAction
              icon={<Trash2 className="h-3.5 w-3.5" />}
              label="Delete"
              danger
              gate={gates.delete}
              onClick={() => {
                setMenuOpen(false);
                onOpenDelete(item);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function MenuAction({
  icon,
  label,
  gate,
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  gate: CapabilityGate;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={gate.isDenied}
      aria-disabled={gate.isDenied}
      title={gate.isDenied ? gate.tooltip : label}
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs disabled:cursor-not-allowed disabled:opacity-45 ${
        danger
          ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function FallbackGlyph({ kind }: { kind: NavItem['media_kind'] }) {
  return (
    <div className="flex h-full w-full items-center justify-center text-slate-400 dark:text-slate-600">
      {kind === 'video' ? (
        <Film className="h-10 w-10 text-sky-500/70" />
      ) : kind === 'audio' ? (
        <Music className="h-10 w-10 text-violet-500/70" />
      ) : (
        <FileIcon className="h-10 w-10" />
      )}
    </div>
  );
}
