import type { RefObject } from 'react';
import type { NavItem } from '../../api/client';
import type { ThumbnailFitMode } from '../../components/SettingsProvider';
import { FolderCollageCard } from './FolderCollageCard';
import { MediaCard, type ObjectActionGates } from './MediaCard';
import { cardWidthToThumbSize, clampCardWidth } from './zoom';

interface PicasaGalleryGridProps {
  profileId: string;
  bucket: string;
  items: NavItem[];
  cardWidth: number;
  selectedKeys: Set<string>;
  focusedKey?: string | null;
  thumbnailFit?: ThumbnailFitMode;
  showFolderCovers?: boolean;
  gridRef?: RefObject<HTMLDivElement | null>;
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

export function PicasaGalleryGrid({
  profileId,
  bucket,
  items,
  cardWidth,
  selectedKeys,
  focusedKey = null,
  thumbnailFit = 'cover',
  showFolderCovers = true,
  gridRef,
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
}: PicasaGalleryGridProps) {
  const width = clampCardWidth(cardWidth);
  const thumbSize = cardWidthToThumbSize(width);
  const selectionActive = selectedKeys.size > 0;

  return (
    <div
      ref={gridRef}
      data-testid="picasa-gallery-grid"
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(${width}px, 1fr))`,
      }}
      className="grid gap-3.5"
    >
      {items.map((item) =>
        item.kind === 'folder' ? (
          <FolderCollageCard
            key={item.key}
            profileId={profileId}
            bucket={bucket}
            folder={item}
            canReadMedia={!gates.read.isDenied}
            showFolderCovers={showFolderCovers}
            focused={focusedKey === item.key}
            deleteGate={gates.delete}
            onOpenFolder={onOpenFolder}
            onDeletePrefix={onDeletePrefix}
          />
        ) : (
          <MediaCard
            key={item.key}
            profileId={profileId}
            bucket={bucket}
            item={item}
            thumbSize={thumbSize}
            thumbnailFit={thumbnailFit}
            focused={focusedKey === item.key}
            selected={selectedKeys.has(item.key)}
            selectionActive={selectionActive}
            gates={gates}
            onToggleSelect={onToggleSelect}
            onOpenPreview={onOpenPreview}
            onOpenTags={onOpenTags}
            onOpenCopy={onOpenCopy}
            onOpenMove={onOpenMove}
            onOpenPresign={onOpenPresign}
            onOpenDelete={onOpenDelete}
          />
        ),
      )}
    </div>
  );
}
