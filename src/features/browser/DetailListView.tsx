import {
  Copy,
  Download,
  File as FileIcon,
  Film,
  Folder,
  Link2,
  Move,
  Music,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  buildDownloadUrl,
  buildThumbnailUrl,
  type NavItem,
} from '../../api/client';
import { formatBytes, formatDate } from '../../components/format';
import type { ObjectActionGates } from '../gallery/MediaCard';

interface DetailListViewProps {
  profileId: string;
  bucket: string;
  items: NavItem[];
  selectedKeys: Set<string>;
  focusedKey?: string | null;
  gates: ObjectActionGates;
  onToggleSelect: (key: string) => void;
  onOpenFolder: (prefix: string) => void;
  onDeletePrefix: (prefix: string) => void;
  onOpenPreview: (item: NavItem) => void;
  onOpenTags: (item: NavItem) => void;
  onOpenCopy: (item: NavItem) => void;
  onOpenMove: (item: NavItem) => void;
  onOpenPresign: (item: NavItem) => void;
  onOpenDelete: (item: NavItem) => void;
}

export function DetailListView({
  profileId,
  bucket,
  items,
  selectedKeys,
  focusedKey = null,
  gates,
  onToggleSelect,
  onOpenFolder,
  onDeletePrefix,
  onOpenPreview,
  onOpenTags,
  onOpenCopy,
  onOpenMove,
  onOpenPresign,
  onOpenDelete,
}: DetailListViewProps) {
  return (
    <div
      data-testid="detail-list-view"
      className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900"
    >
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
          <tr>
            <th className="w-9 px-3 py-2.5" />
            <th className="px-3 py-2.5">Name</th>
            <th className="px-3 py-2.5">Type</th>
            <th className="px-3 py-2.5 text-right">Size</th>
            <th className="px-3 py-2.5">Modified</th>
            <th className="hidden px-3 py-2.5 lg:table-cell">ETag</th>
            <th className="px-3 py-2.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => {
            const isFolder = item.kind === 'folder';
            const checked = selectedKeys.has(item.key);
            const focused = focusedKey === item.key;
            return (
              <tr
                key={item.key}
                data-item-key={item.key}
                data-focused={focused ? 'true' : undefined}
                className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                  checked ? 'bg-sky-50/70 dark:bg-sky-950/20' : ''
                } ${focused ? 'ring-2 ring-inset ring-sky-500' : ''}`}
              >
                <td className="px-3 py-2">
                  {!isFolder && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${item.name}`}
                      checked={checked}
                      onChange={() => onToggleSelect(item.key)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                  )}
                </td>

                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      isFolder ? onOpenFolder(item.key) : onOpenPreview(item)
                    }
                    className="flex items-center gap-2.5 text-left font-medium text-slate-800 hover:text-sky-600 dark:text-slate-100 dark:hover:text-sky-400"
                    title={item.key}
                  >
                    <RowIcon
                      profileId={profileId}
                      bucket={bucket}
                      item={item}
                      canThumb={!gates.read.isDenied}
                    />
                    <span className="max-w-xs truncate">{item.name}</span>
                  </button>
                </td>

                <td className="px-3 py-2 capitalize text-slate-500 dark:text-slate-400">
                  {item.media_kind}
                </td>

                <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-300">
                  {isFolder ? '—' : formatBytes(item.size)}
                </td>

                <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                  {isFolder ? '—' : formatDate(item.last_modified)}
                </td>

                <td className="hidden max-w-32 truncate px-3 py-2 font-mono text-[11px] text-slate-400 lg:table-cell">
                  {item.etag ?? '—'}
                </td>

                <td className="px-3 py-2 text-right">
                  {isFolder ? (
                    <button
                      type="button"
                      disabled={gates.delete.isDenied}
                      aria-disabled={gates.delete.isDenied}
                      title={
                        gates.delete.isDenied
                          ? gates.delete.tooltip
                          : `Delete folder ${item.name} recursively`
                      }
                      onClick={() => onDeletePrefix(item.key)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <div className="inline-flex items-center justify-end gap-0.5">
                      <a
                        href={
                          gates.read.isDenied
                            ? undefined
                            : buildDownloadUrl(profileId, bucket, item.key)
                        }
                        aria-disabled={gates.read.isDenied}
                        title={gates.read.isDenied ? gates.read.tooltip : 'Download'}
                        onClick={(e) => {
                          if (gates.read.isDenied) e.preventDefault();
                        }}
                        className={`rounded p-1 ${
                          gates.read.isDenied
                            ? 'cursor-not-allowed text-slate-300 opacity-40'
                            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <RowActionButton
                        icon={<Tag className="h-3.5 w-3.5" />}
                        title={gates.readTags.isDenied ? gates.readTags.tooltip : 'Tags'}
                        disabled={gates.readTags.isDenied}
                        onClick={() => onOpenTags(item)}
                      />
                      <RowActionButton
                        icon={<Move className="h-3.5 w-3.5" />}
                        title={gates.move.isDenied ? gates.move.tooltip : 'Rename / Move'}
                        disabled={gates.move.isDenied}
                        onClick={() => onOpenMove(item)}
                      />
                      <RowActionButton
                        icon={<Copy className="h-3.5 w-3.5" />}
                        title={gates.copy.isDenied ? gates.copy.tooltip : 'Copy'}
                        disabled={gates.copy.isDenied}
                        onClick={() => onOpenCopy(item)}
                      />
                      <RowActionButton
                        icon={<Link2 className="h-3.5 w-3.5" />}
                        title={gates.presignGet.isDenied ? gates.presignGet.tooltip : 'Presign URL'}
                        disabled={gates.presignGet.isDenied}
                        onClick={() => onOpenPresign(item)}
                      />
                      <RowActionButton
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                        title={gates.delete.isDenied ? gates.delete.tooltip : 'Delete'}
                        disabled={gates.delete.isDenied}
                        danger
                        onClick={() => onOpenDelete(item)}
                      />
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RowActionButton({
  icon,
  title,
  disabled,
  danger = false,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  disabled: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-disabled={disabled}
      title={title}
      onClick={onClick}
      className={`rounded p-1 disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? 'text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40'
          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800'
      }`}
    >
      {icon}
    </button>
  );
}

function RowIcon({
  profileId,
  bucket,
  item,
  canThumb,
}: {
  profileId: string;
  bucket: string;
  item: NavItem;
  canThumb: boolean;
}) {
  if (item.kind === 'folder') {
    return <Folder className="h-5 w-5 shrink-0 text-amber-500" />;
  }
  if (item.media_kind === 'image' && canThumb) {
    return (
      <img
        src={buildThumbnailUrl(profileId, bucket, item.key, 'sm')}
        alt=""
        loading="lazy"
        className="h-7 w-7 shrink-0 rounded object-cover bg-slate-100 dark:bg-slate-800"
      />
    );
  }
  if (item.media_kind === 'video') {
    return <Film className="h-5 w-5 shrink-0 text-sky-500" />;
  }
  if (item.media_kind === 'audio') {
    return <Music className="h-5 w-5 shrink-0 text-violet-500" />;
  }
  return <FileIcon className="h-5 w-5 shrink-0 text-slate-400" />;
}
