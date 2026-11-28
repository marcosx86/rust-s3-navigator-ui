import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { clampCardWidth, DEFAULT_CARD_WIDTH } from '../features/gallery/zoom';
import type { ViewMode } from '../hooks/useBrowserUrlState';

export type InspectorNavBehavior = 'keep_last' | 'always_show' | 'always_hide';
export type SidebarStartupMode = 'remember' | 'expanded' | 'collapsed';
export type PaginationPosition = 'top' | 'bottom';
export type ThumbnailFitMode = 'cover' | 'contain';
export type FilmstripVisibility = 'auto' | 'hidden';
export type ImageZoomNavBehavior = 'reset' | 'keep';
export type PerPageOption = 24 | 48 | 96 | 192;

export interface UiSettings {
  defaultViewMode: ViewMode;
  defaultPerPage: PerPageOption;
  paginationPosition: PaginationPosition;
  sidebarStartup: SidebarStartupMode;
  lastSidebarCollapsed: boolean;
  rememberZoomWidth: boolean;
  savedCardWidth: number;
  thumbnailFit: ThumbnailFitMode;
  showFolderCovers: boolean;
  inspectorOnNavigate: InspectorNavBehavior;
  lastInspectorOpen: boolean;
  lightboxFilmstrip: FilmstripVisibility;
  includeExifGpsByDefault: boolean;
  imageZoomOnNavigate: ImageZoomNavBehavior;
  enableKeyboardShortcuts: boolean;
  showShortcutHints: boolean;
}

export const SETTINGS_STORAGE_KEY = 's3nav-settings';

export const DEFAULT_UI_SETTINGS: UiSettings = {
  defaultViewMode: 'gallery',
  defaultPerPage: 48,
  paginationPosition: 'bottom',
  sidebarStartup: 'remember',
  lastSidebarCollapsed: false,
  rememberZoomWidth: true,
  savedCardWidth: DEFAULT_CARD_WIDTH,
  thumbnailFit: 'cover',
  showFolderCovers: true,
  inspectorOnNavigate: 'keep_last',
  lastInspectorOpen: true,
  lightboxFilmstrip: 'auto',
  includeExifGpsByDefault: false,
  imageZoomOnNavigate: 'reset',
  enableKeyboardShortcuts: true,
  showShortcutHints: true,
};

const VALID_PER_PAGE = new Set<number>([24, 48, 96, 192]);

/**
 * Validates raw persisted JSON from localStorage into a safe UiSettings object.
 */
export function parseStoredSettings(raw: string | null): UiSettings {
  if (!raw) return { ...DEFAULT_UI_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_UI_SETTINGS };
    }

    const defaultViewMode: ViewMode =
      parsed.defaultViewMode === 'list' ? 'list' : 'gallery';
    const defaultPerPage: PerPageOption =
      typeof parsed.defaultPerPage === 'number' && VALID_PER_PAGE.has(parsed.defaultPerPage)
        ? (parsed.defaultPerPage as PerPageOption)
        : DEFAULT_UI_SETTINGS.defaultPerPage;
    const paginationPosition: PaginationPosition =
      parsed.paginationPosition === 'top' ? 'top' : 'bottom';
    const sidebarStartup: SidebarStartupMode =
      parsed.sidebarStartup === 'expanded' || parsed.sidebarStartup === 'collapsed'
        ? parsed.sidebarStartup
        : 'remember';
    const lastSidebarCollapsed =
      typeof parsed.lastSidebarCollapsed === 'boolean'
        ? parsed.lastSidebarCollapsed
        : DEFAULT_UI_SETTINGS.lastSidebarCollapsed;
    const rememberZoomWidth =
      typeof parsed.rememberZoomWidth === 'boolean'
        ? parsed.rememberZoomWidth
        : DEFAULT_UI_SETTINGS.rememberZoomWidth;
    const savedCardWidth =
      typeof parsed.savedCardWidth === 'number'
        ? clampCardWidth(parsed.savedCardWidth)
        : DEFAULT_UI_SETTINGS.savedCardWidth;
    const thumbnailFit: ThumbnailFitMode =
      parsed.thumbnailFit === 'contain' ? 'contain' : 'cover';
    const showFolderCovers =
      typeof parsed.showFolderCovers === 'boolean'
        ? parsed.showFolderCovers
        : DEFAULT_UI_SETTINGS.showFolderCovers;
    const inspectorOnNavigate: InspectorNavBehavior =
      parsed.inspectorOnNavigate === 'always_show' ||
      parsed.inspectorOnNavigate === 'always_hide'
        ? parsed.inspectorOnNavigate
        : 'keep_last';
    const lastInspectorOpen =
      typeof parsed.lastInspectorOpen === 'boolean'
        ? parsed.lastInspectorOpen
        : DEFAULT_UI_SETTINGS.lastInspectorOpen;
    const lightboxFilmstrip: FilmstripVisibility =
      parsed.lightboxFilmstrip === 'hidden' ? 'hidden' : 'auto';
    const includeExifGpsByDefault =
      typeof parsed.includeExifGpsByDefault === 'boolean'
        ? parsed.includeExifGpsByDefault
        : DEFAULT_UI_SETTINGS.includeExifGpsByDefault;
    const imageZoomOnNavigate: ImageZoomNavBehavior =
      parsed.imageZoomOnNavigate === 'keep' ? 'keep' : 'reset';
    const enableKeyboardShortcuts =
      typeof parsed.enableKeyboardShortcuts === 'boolean'
        ? parsed.enableKeyboardShortcuts
        : DEFAULT_UI_SETTINGS.enableKeyboardShortcuts;
    const showShortcutHints =
      typeof parsed.showShortcutHints === 'boolean'
        ? parsed.showShortcutHints
        : DEFAULT_UI_SETTINGS.showShortcutHints;

    return {
      defaultViewMode,
      defaultPerPage,
      paginationPosition,
      sidebarStartup,
      lastSidebarCollapsed,
      rememberZoomWidth,
      savedCardWidth,
      thumbnailFit,
      showFolderCovers,
      inspectorOnNavigate,
      lastInspectorOpen,
      lightboxFilmstrip,
      includeExifGpsByDefault,
      imageZoomOnNavigate,
      enableKeyboardShortcuts,
      showShortcutHints,
    };
  } catch {
    return { ...DEFAULT_UI_SETTINGS };
  }
}

function readStoredSettings(): UiSettings {
  try {
    return parseStoredSettings(localStorage.getItem(SETTINGS_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_UI_SETTINGS };
  }
}

interface SettingsContextValue {
  settings: UiSettings;
  updateSettings: (
    patch: Partial<UiSettings> | ((prev: UiSettings) => UiSettings),
  ) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<UiSettings>(readStoredSettings);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage write failures
    }
  }, [settings]);

  const updateSettings = useCallback(
    (patch: Partial<UiSettings> | ((prev: UiSettings) => UiSettings)) => {
      setSettings((prev) =>
        typeof patch === 'function' ? patch(prev) : { ...prev, ...patch },
      );
    },
    [],
  );

  const resetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_UI_SETTINGS });
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, updateSettings, resetSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside SettingsProvider');
  }
  return ctx;
}
