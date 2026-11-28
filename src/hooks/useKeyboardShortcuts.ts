import { useEffect } from 'react';
import type { MediaFilter, NavItem } from '../api/client';
import type { ViewMode } from './useBrowserUrlState';

export type MoveDirection = 'up' | 'down' | 'left' | 'right';

/**
 * Returns true when keyboard events originate inside an editable form field.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) return true;
  if (typeof el.closest === 'function' && el.closest('[contenteditable="true"]')) {
    return true;
  }
  return false;
}

/**
 * Computes the next focus index for 1D lists or 2D responsive CSS grids.
 */
export function computeGridMoveIndex(
  currentIndex: number,
  total: number,
  columns: number,
  direction: MoveDirection,
): number {
  if (total <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= total) return 0;

  const safeCols = Math.max(1, Math.floor(columns));
  if (direction === 'left') {
    return Math.max(0, currentIndex - 1);
  }
  if (direction === 'right') {
    return Math.min(total - 1, currentIndex + 1);
  }
  if (direction === 'up') {
    return Math.max(0, currentIndex - safeCols);
  }
  return Math.min(total - 1, currentIndex + safeCols);
}

/**
 * Infers active CSS grid column count from computed gridTemplateColumns.
 */
export function getGridColumnCount(gridEl: HTMLElement | null): number {
  if (!gridEl || typeof window === 'undefined') return 1;
  const computed = window.getComputedStyle(gridEl).gridTemplateColumns;
  if (!computed || computed === 'none') return 1;
  const tracks = computed
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  return Math.max(1, tracks.length);
}

const MEDIA_FILTERS_BY_DIGIT: Record<string, MediaFilter> = {
  '1': 'all',
  '2': 'image',
  '3': 'video',
  '4': 'audio',
  '5': 'other',
};

export interface WorkspaceShortcutsOptions {
  enabled: boolean;
  overlayOpen: boolean;
  textModalOpen: boolean;
  hasActiveBucket: boolean;
  viewMode: ViewMode;
  items: NavItem[];
  focusedKey: string | null;
  selectedCount: number;
  canGoUp: boolean;
  hasPrevPage: boolean;
  hasNextPage: boolean;
  canWrite: boolean;
  canDelete: boolean;
  gridElRef: React.RefObject<HTMLElement | null>;
  onToggleShortcuts: () => void;
  onToggleSettings: () => void;
  onFocusSearch: () => void;
  onToggleSidebar: () => void;
  onToggleViewMode: () => void;
  onRefresh: () => void;
  onMediaFilterChange: (filter: MediaFilter) => void;
  onTriggerUpload: () => void;
  onNewFolder: () => void;
  onOpenProfiles: () => void;
  onOpenPermissions: () => void;
  onGoParent: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
  onAdjustZoom: (deltaPx: number) => void;
  onFocusKey: (key: string | null) => void;
  onActivateItem: (item: NavItem) => void;
  onToggleSelectKey: (key: string) => void;
  onSelectAllPage: () => void;
  onClearSelection: () => void;
  onDeleteAction: (focusedItem: NavItem | null) => void;
}

export function useWorkspaceShortcuts({
  enabled,
  overlayOpen,
  textModalOpen,
  hasActiveBucket,
  viewMode,
  items,
  focusedKey,
  selectedCount,
  canGoUp,
  hasPrevPage,
  hasNextPage,
  canWrite,
  canDelete,
  gridElRef,
  onToggleShortcuts,
  onToggleSettings,
  onFocusSearch,
  onToggleSidebar,
  onToggleViewMode,
  onRefresh,
  onMediaFilterChange,
  onTriggerUpload,
  onNewFolder,
  onOpenProfiles,
  onOpenPermissions,
  onGoParent,
  onPrevPage,
  onNextPage,
  onAdjustZoom,
  onFocusKey,
  onActivateItem,
  onToggleSelectKey,
  onSelectAllPage,
  onClearSelection,
  onDeleteAction,
}: WorkspaceShortcutsOptions) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editable = isEditableTarget(e.target);

      // Escape fallback when no overlay is open clears selection then focus ring
      if (e.key === 'Escape' && !overlayOpen && !editable) {
        if (selectedCount > 0) {
          onClearSelection();
          return;
        }
        if (focusedKey !== null) {
          onFocusKey(null);
        }
        return;
      }

      if (!enabled || editable) return;

      const hasMod = e.ctrlKey || e.metaKey;
      const hasAlt = e.altKey;

      // Global ? (Shortcuts Help) when no text input modal is open
      if (e.key === '?' && !hasMod && !hasAlt && !textModalOpen) {
        e.preventDefault();
        onToggleShortcuts();
        return;
      }

      // Global , or Ctrl/Cmd+, (Settings Menu) when no text input modal is open
      if (e.key === ',' && !hasAlt && !e.shiftKey && !textModalOpen) {
        e.preventDefault();
        onToggleSettings();
        return;
      }

      // Pause workspace-only shortcuts while any modal/drawer/lightbox is open
      if (overlayOpen) return;

      // Search focus: / or Ctrl/Cmd+K
      if ((e.key === '/' && !hasMod && !hasAlt && !e.shiftKey) || (hasMod && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        onFocusSearch();
        return;
      }

      // Ctrl/Cmd+A: select all objects on current page
      if (hasMod && !hasAlt && e.key.toLowerCase() === 'a') {
        if (!hasActiveBucket) return;
        e.preventDefault();
        onSelectAllPage();
        return;
      }

      // Ignore remaining shortcuts if Ctrl/Cmd is held
      if (hasMod) return;

      // Alt+ArrowUp -> parent folder
      if (hasAlt && e.key === 'ArrowUp') {
        if (hasActiveBucket && canGoUp) {
          e.preventDefault();
          onGoParent();
        }
        return;
      }

      if (hasAlt) return;

      const lower = e.key.toLowerCase();

      // Shift-modified workspace triggers
      if (e.shiftKey) {
        if (lower === 'n' && hasActiveBucket && canWrite) {
          e.preventDefault();
          onNewFolder();
        } else if (lower === 'p') {
          e.preventDefault();
          onOpenProfiles();
        } else if (lower === 'i' && hasActiveBucket) {
          e.preventDefault();
          onOpenPermissions();
        }
        return;
      }

      // Digit 1..5 -> media filter pills
      if (e.key in MEDIA_FILTERS_BY_DIGIT) {
        if (!hasActiveBucket) return;
        e.preventDefault();
        onMediaFilterChange(MEDIA_FILTERS_BY_DIGIT[e.key]);
        return;
      }

      if (lower === 'b') {
        e.preventDefault();
        onToggleSidebar();
        return;
      }
      if (lower === 'v') {
        if (!hasActiveBucket) return;
        e.preventDefault();
        onToggleViewMode();
        return;
      }
      if (lower === 'r') {
        if (!hasActiveBucket) return;
        e.preventDefault();
        onRefresh();
        return;
      }
      if (lower === 'u') {
        if (!hasActiveBucket || !canWrite) return;
        e.preventDefault();
        onTriggerUpload();
        return;
      }

      if (!hasActiveBucket) return;

      if (e.key === 'Backspace' && canGoUp) {
        e.preventDefault();
        onGoParent();
        return;
      }

      if (e.key === '[' || e.key === 'PageUp') {
        if (hasPrevPage) {
          e.preventDefault();
          onPrevPage();
        }
        return;
      }
      if (e.key === ']' || e.key === 'PageDown') {
        if (hasNextPage) {
          e.preventDefault();
          onNextPage();
        }
        return;
      }

      if ((e.key === '+' || e.key === '=') && viewMode === 'gallery') {
        e.preventDefault();
        onAdjustZoom(20);
        return;
      }
      if (e.key === '-' && viewMode === 'gallery') {
        e.preventDefault();
        onAdjustZoom(-20);
        return;
      }

      // Item list / grid navigation
      if (items.length === 0) return;

      const currentIdx = focusedKey
        ? items.findIndex((item) => item.key === focusedKey)
        : -1;
      const focusedItem = currentIdx >= 0 ? items[currentIdx] : null;

      let direction: MoveDirection | null = null;
      if (e.key === 'ArrowLeft' || lower === 'h') direction = 'left';
      else if (e.key === 'ArrowRight' || lower === 'l') direction = 'right';
      else if (e.key === 'ArrowUp' || lower === 'k') direction = 'up';
      else if (e.key === 'ArrowDown' || lower === 'j') direction = 'down';

      if (direction) {
        e.preventDefault();
        const cols =
          viewMode === 'gallery' ? getGridColumnCount(gridElRef.current) : 1;
        const effectiveDir =
          viewMode === 'list' && (direction === 'left' || direction === 'right')
            ? direction === 'left'
              ? 'up'
              : 'down'
            : direction;
        const nextIdx = computeGridMoveIndex(
          currentIdx,
          items.length,
          cols,
          effectiveDir,
        );
        if (nextIdx >= 0 && nextIdx < items.length) {
          onFocusKey(items[nextIdx].key);
        }
        return;
      }

      if (e.key === 'Home') {
        e.preventDefault();
        onFocusKey(items[0].key);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        onFocusKey(items[items.length - 1].key);
        return;
      }

      if (e.key === 'Enter' && focusedItem) {
        e.preventDefault();
        onActivateItem(focusedItem);
        return;
      }

      if ((e.key === ' ' || lower === 'x') && focusedItem) {
        if (focusedItem.kind === 'object') {
          e.preventDefault();
          onToggleSelectKey(focusedItem.key);
        }
        return;
      }

      if (e.key === 'Delete' && canDelete) {
        if (selectedCount > 0 || focusedItem) {
          e.preventDefault();
          onDeleteAction(focusedItem);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canDelete,
    canGoUp,
    canWrite,
    enabled,
    focusedKey,
    gridElRef,
    hasActiveBucket,
    hasNextPage,
    hasPrevPage,
    items,
    onActivateItem,
    onAdjustZoom,
    onClearSelection,
    onDeleteAction,
    onFocusKey,
    onFocusSearch,
    onGoParent,
    onMediaFilterChange,
    onNewFolder,
    onNextPage,
    onOpenPermissions,
    onOpenProfiles,
    onPrevPage,
    onRefresh,
    onSelectAllPage,
    onToggleSelectKey,
    onToggleSettings,
    onToggleShortcuts,
    onToggleSidebar,
    onToggleViewMode,
    onTriggerUpload,
    overlayOpen,
    selectedCount,
    textModalOpen,
    viewMode,
  ]);
}
