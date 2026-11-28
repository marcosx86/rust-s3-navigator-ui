import { useEffect, type ReactNode } from 'react';
import {
  Eye,
  Keyboard,
  LayoutGrid,
  Monitor,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type { ViewMode } from '../hooks/useBrowserUrlState';
import {
  useSettings,
  type FilmstripVisibility,
  type ImageZoomNavBehavior,
  type InspectorNavBehavior,
  type PaginationPosition,
  type PerPageOption,
  type SidebarStartupMode,
  type ThumbnailFitMode,
} from './SettingsProvider';
import {
  CUSTOM_THEMES,
  getCustomThemeMeta,
  useTheme,
  type BaseTheme,
} from './ThemeProvider';

interface SettingsMenuProps {
  open: boolean;
  onClose: () => void;
  onOpenShortcuts: () => void;
  suppressEscape?: boolean;
}

const PER_PAGE_OPTIONS: readonly PerPageOption[] = [24, 48, 96, 192];

export function SettingsMenu({
  open,
  onClose,
  onOpenShortcuts,
  suppressEscape = false,
}: SettingsMenuProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { settings, updateSettings, resetSettings } = useSettings();

  useEffect(() => {
    if (!open || suppressEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, suppressEscape]);

  if (!open) return null;

  return (
    <div
      data-testid="settings-backdrop"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        data-testid="settings-menu"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                UI Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize appearance, gallery layout, media inspector, and shortcuts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="thin-scrollbar flex-1 space-y-6 overflow-y-auto p-5 text-xs">
          {/* Appearance & Layout */}
          <SettingsSection
            icon={<Monitor className="h-3.5 w-3.5" />}
            title="Appearance & Layout"
          >
            {(() => {
              const customMeta = getCustomThemeMeta(theme);
              const baseThemeValue = customMeta ? null : (theme as BaseTheme);
              return (
                <>
                  <SettingRow
                    label="UI Theme"
                    description={
                      customMeta
                        ? `Custom palette: ${customMeta.label} (${customMeta.polarity})`
                        : theme === 'system'
                          ? `Following OS preference (currently ${resolvedTheme})`
                          : `Forced ${theme} mode`
                    }
                  >
                    <SegmentedControl<BaseTheme>
                      ariaLabel="UI Theme"
                      value={baseThemeValue}
                      onChange={setTheme}
                      options={[
                        { value: 'system', label: 'System', icon: <Monitor className="h-3.5 w-3.5" /> },
                        { value: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
                        { value: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> },
                      ]}
                    />
                  </SettingRow>

                  <div className="space-y-2.5 py-3">
                    <div>
                      <div className="font-medium text-slate-800 dark:text-slate-100">
                        Color Themes
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Settings-only curated palettes (top bar keeps System / Light / Dark cycle)
                      </div>
                    </div>
                    <div
                      role="group"
                      aria-label="Color themes"
                      className="grid grid-cols-2 gap-2 sm:grid-cols-5"
                    >
                      {CUSTOM_THEMES.map((item) => {
                        const active = theme === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={active}
                            data-testid={`theme-option-${item.id}`}
                            onClick={() => setTheme(item.id)}
                            className={`flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-all ${
                              active
                                ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500/40 dark:bg-sky-950/50'
                                : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-1">
                              <span className="inline-flex items-center gap-1" aria-hidden="true">
                                {item.swatches.map((hex, idx) => (
                                  <span
                                    key={idx}
                                    style={{ backgroundColor: hex }}
                                    className="h-3 w-3 rounded-full border border-black/15 dark:border-white/20"
                                  />
                                ))}
                              </span>
                              <span className="rounded bg-slate-200/70 px-1 py-0.2 text-[9px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {item.polarity}
                              </span>
                            </div>
                            <span className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                              {item.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              );
            })()}

            <SettingRow
              label="Default view mode"
              description="Used when the URL does not specify ?view="
            >
              <SegmentedControl<ViewMode>
                ariaLabel="Default view mode"
                value={settings.defaultViewMode}
                onChange={(defaultViewMode) => updateSettings({ defaultViewMode })}
                options={[
                  { value: 'gallery', label: 'Gallery' },
                  { value: 'list', label: 'List' },
                ]}
              />
            </SettingRow>

            <SettingRow
              label="Default items per page"
              description="Initial page size when ?per_page= is omitted"
            >
              <select
                aria-label="Default items per page"
                value={settings.defaultPerPage}
                onChange={(e) =>
                  updateSettings({
                    defaultPerPage: Number.parseInt(e.target.value, 10) as PerPageOption,
                  })
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PER_PAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} items
                  </option>
                ))}
              </select>
            </SettingRow>

            <SettingRow
              label="Pagination panel position"
              description="Place Picasa page controls above or below the listing"
            >
              <SegmentedControl<PaginationPosition>
                ariaLabel="Pagination panel position"
                value={settings.paginationPosition}
                onChange={(paginationPosition) => updateSettings({ paginationPosition })}
                options={[
                  { value: 'top', label: 'Top' },
                  { value: 'bottom', label: 'Bottom' },
                ]}
              />
            </SettingRow>

            <SettingRow
              label="Sidebar startup state"
              description="Initial sidebar state when loading the workspace"
            >
              <select
                aria-label="Sidebar startup state"
                value={settings.sidebarStartup}
                onChange={(e) =>
                  updateSettings({
                    sidebarStartup: e.target.value as SidebarStartupMode,
                  })
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="remember">Remember last</option>
                <option value="expanded">Always expanded</option>
                <option value="collapsed">Always collapsed</option>
              </select>
            </SettingRow>
          </SettingsSection>

          {/* Gallery */}
          <SettingsSection
            icon={<LayoutGrid className="h-3.5 w-3.5" />}
            title="Gallery"
          >
            <SettingRow
              label="Remember thumbnail zoom width"
              description="Persist the Picasa zoom slider size across reloads"
            >
              <SwitchToggle
                ariaLabel="Remember thumbnail zoom width"
                checked={settings.rememberZoomWidth}
                onChange={(rememberZoomWidth) => updateSettings({ rememberZoomWidth })}
              />
            </SettingRow>

            <SettingRow
              label="Thumbnail fit mode"
              description="Crop thumbnails to fill 4:3 cards or fit the entire frame"
            >
              <SegmentedControl<ThumbnailFitMode>
                ariaLabel="Thumbnail fit mode"
                value={settings.thumbnailFit}
                onChange={(thumbnailFit) => updateSettings({ thumbnailFit })}
                options={[
                  { value: 'cover', label: 'Fill (crop)' },
                  { value: 'contain', label: 'Fit (full)' },
                ]}
              />
            </SettingRow>

            <SettingRow
              label="Folder cover collages"
              description="Fetch 2×2 preview thumbnails for folder cards"
            >
              <SwitchToggle
                ariaLabel="Folder cover collages"
                checked={settings.showFolderCovers}
                onChange={(showFolderCovers) => updateSettings({ showFolderCovers })}
              />
            </SettingRow>
          </SettingsSection>

          {/* Media Lightbox & Inspector */}
          <SettingsSection
            icon={<Eye className="h-3.5 w-3.5" />}
            title="Media Lightbox & Inspector"
          >
            <SettingRow
              label="Inspect panel state while navigating media"
              description="Controls the right-hand EXIF & metadata panel when switching items"
            >
              <select
                aria-label="Inspect panel state while navigating media"
                value={settings.inspectorOnNavigate}
                onChange={(e) =>
                  updateSettings({
                    inspectorOnNavigate: e.target.value as InspectorNavBehavior,
                  })
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="keep_last">Keep last state</option>
                <option value="always_show">Always show</option>
                <option value="always_hide">Always hide</option>
              </select>
            </SettingRow>

            <SettingRow
              label="Lightbox filmstrip"
              description="Show thumbnail strip along the bottom of the lightbox"
            >
              <select
                aria-label="Lightbox filmstrip"
                value={settings.lightboxFilmstrip}
                onChange={(e) =>
                  updateSettings({
                    lightboxFilmstrip: e.target.value as FilmstripVisibility,
                  })
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="auto">Auto (when &gt;1 item)</option>
                <option value="hidden">Always hide</option>
              </select>
            </SettingRow>

            <SettingRow
              label="Include EXIF GPS by default"
              description="Request GPS coordinates automatically in the media inspector"
            >
              <SwitchToggle
                ariaLabel="Include EXIF GPS by default"
                checked={settings.includeExifGpsByDefault}
                onChange={(includeExifGpsByDefault) =>
                  updateSettings({ includeExifGpsByDefault })
                }
              />
            </SettingRow>

            <SettingRow
              label="Image zoom when navigating"
              description="Reset zoom to fit or preserve magnification between photos"
            >
              <select
                aria-label="Image zoom when navigating"
                value={settings.imageZoomOnNavigate}
                onChange={(e) =>
                  updateSettings({
                    imageZoomOnNavigate: e.target.value as ImageZoomNavBehavior,
                  })
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="reset">Reset to fit</option>
                <option value="keep">Keep zoom level</option>
              </select>
            </SettingRow>
          </SettingsSection>

          {/* Navigation & Shortcuts */}
          <SettingsSection
            icon={<Keyboard className="h-3.5 w-3.5" />}
            title="Navigation & Shortcuts"
          >
            <SettingRow
              label="Enable keyboard shortcuts"
              description="Use single-key and arrow navigation across workspace & lightbox"
            >
              <SwitchToggle
                ariaLabel="Enable keyboard shortcuts"
                checked={settings.enableKeyboardShortcuts}
                onChange={(enableKeyboardShortcuts) =>
                  updateSettings({ enableKeyboardShortcuts })
                }
              />
            </SettingRow>

            <SettingRow
              label="Show shortcut hints"
              description="Display keyboard keycaps in search, footer, and lightbox controls"
            >
              <SwitchToggle
                ariaLabel="Show shortcut hints"
                checked={settings.showShortcutHints}
                onChange={(showShortcutHints) => updateSettings({ showShortcutHints })}
              />
            </SettingRow>

            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-500 dark:text-slate-400">
                Browse all workspace and lightbox keybindings
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShortcuts();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Keyboard className="h-3.5 w-3.5" />
                View keyboard shortcuts
                <kbd className="rounded border border-slate-300 bg-white px-1 py-0.2 font-mono text-[10px] text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  ?
                </kbd>
              </button>
            </div>
          </SettingsSection>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={() => {
              resetSettings();
              setTheme('system');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function SettingsSection({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {icon}
        <span>{title}</span>
      </h3>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-3.5 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
        {children}
      </div>
    </section>
  );
}

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="font-medium text-slate-800 dark:text-slate-100">{label}</div>
        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          {description}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  onChange,
  options,
}: {
  ariaLabel: string;
  value: T | null;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string; icon?: ReactNode }>;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              active
                ? 'bg-sky-600 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function SwitchToggle({
  ariaLabel,
  checked,
  onChange,
}: {
  ariaLabel: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={ariaLabel}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
        checked
          ? 'border-sky-600 bg-sky-600'
          : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}
