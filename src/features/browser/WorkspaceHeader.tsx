import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronRight,
  Keyboard,
  LayoutGrid,
  List,
  PanelLeftOpen,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type {
  BreadcrumbItem,
  MediaFilter,
  SortField,
  SortOrder,
} from '../../api/client';
import { ThemeToggle } from '../../components/ThemeProvider';
import type { ViewMode } from '../../hooks/useBrowserUrlState';

interface WorkspaceHeaderProps {
  sidebarCollapsed: boolean;
  breadcrumbs: BreadcrumbItem[];
  searchValue: string;
  mediaFilter: MediaFilter;
  sortField: SortField;
  sortOrder: SortOrder;
  viewMode: ViewMode;
  refreshing: boolean;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  showShortcutHints?: boolean;
  onExpandSidebar: () => void;
  onNavigatePrefix: (prefix: string) => void;
  onSearchChange: (search: string) => void;
  onMediaFilterChange: (filter: MediaFilter) => void;
  onSortChange: (sort: SortField, order: SortOrder) => void;
  onViewModeChange: (view: ViewMode) => void;
  onRefresh: () => void;
  onOpenSettings?: () => void;
  onOpenShortcuts?: () => void;
}

const MEDIA_PILLS: ReadonlyArray<{ id: MediaFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Photos' },
  { id: 'video', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
  { id: 'other', label: 'Files' },
];

export function WorkspaceHeader({
  sidebarCollapsed,
  breadcrumbs,
  searchValue,
  mediaFilter,
  sortField,
  sortOrder,
  viewMode,
  refreshing,
  searchInputRef,
  showShortcutHints = true,
  onExpandSidebar,
  onNavigatePrefix,
  onSearchChange,
  onMediaFilterChange,
  onSortChange,
  onViewModeChange,
  onRefresh,
  onOpenSettings,
  onOpenShortcuts,
}: WorkspaceHeaderProps) {
  const [draft, setDraft] = useState<{ synced: string; text: string }>({
    synced: searchValue,
    text: searchValue,
  });
  const timerRef = useRef<number | null>(null);

  const localSearch = draft.synced === searchValue ? draft.text : searchValue;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleSearchInput = (nextText: string) => {
    setDraft({ synced: searchValue, text: nextText });
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      onSearchChange(nextText);
    }, 220);
  };

  return (
    <header className="space-y-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
      {/* Row 1: Breadcrumbs + Global Search + Theme */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {sidebarCollapsed && (
            <button
              type="button"
              onClick={onExpandSidebar}
              aria-label="Expand sidebar"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
            {breadcrumbs.length === 0 ? (
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Select a bucket to browse
              </span>
            ) : (
              breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <div key={crumb.prefix || idx} className="flex items-center gap-1">
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
                    <button
                      type="button"
                      onClick={() => onNavigatePrefix(crumb.prefix)}
                      className={`rounded-md px-1.5 py-0.5 transition-colors ${
                        isLast
                          ? 'font-semibold text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {crumb.label}
                    </button>
                  </div>
                );
              })
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-56 sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Search current folder"
              value={localSearch}
              onChange={(e) => handleSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.currentTarget.blur();
                }
              }}
              placeholder="Filter items…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {localSearch ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  if (timerRef.current !== null) window.clearTimeout(timerRef.current);
                  setDraft({ synced: '', text: '' });
                  onSearchChange('');
                }}
                className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              showShortcutHints && (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-2 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400 dark:border-slate-700 dark:bg-slate-900"
                >
                  /
                </kbd>
              )
            )}
          </div>

          <ThemeToggle />

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              title={showShortcutHints ? 'Keyboard shortcuts (?)' : 'Keyboard shortcuts'}
              aria-label="Keyboard shortcuts"
              data-testid="open-shortcuts-button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Keyboard className="h-4 w-4" />
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title={showShortcutHints ? 'Settings (,)' : 'Settings'}
              aria-label="Open settings"
              data-testid="open-settings-button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Settings className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Media Pills + Sort + View Mode + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Media type filter" className="flex flex-wrap gap-1">
          {MEDIA_PILLS.map((pill) => {
            const active = mediaFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onMediaFilterChange(pill.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
            <select
              aria-label="Sort field"
              value={sortField}
              onChange={(e) => onSortChange(e.target.value as SortField, sortOrder)}
              className="bg-transparent px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
            >
              <option value="name">Name</option>
              <option value="last_modified">Date</option>
              <option value="size">Size</option>
              <option value="type">Type</option>
            </select>
            <button
              type="button"
              aria-label={`Sort direction: ${sortOrder}`}
              title={`Toggle sort order (currently ${sortOrder})`}
              onClick={() => onSortChange(sortField, sortOrder === 'asc' ? 'desc' : 'asc')}
              className="border-l border-slate-200 px-2 py-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {sortOrder === 'asc' ? (
                <ArrowDownAZ className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpAZ className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <div
            role="group"
            aria-label="View mode"
            className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700"
          >
            <button
              type="button"
              aria-label="Gallery view"
              aria-pressed={viewMode === 'gallery'}
              onClick={() => onViewModeChange('gallery')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                viewMode === 'gallery'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Gallery
            </button>
            <button
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => onViewModeChange('list')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>

          <button
            type="button"
            aria-label="Refresh listing"
            onClick={onRefresh}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
    </header>
  );
}
