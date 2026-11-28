import { useEffect } from 'react';
import { Keyboard, SlidersHorizontal, X } from 'lucide-react';
import { useSettings } from './SettingsProvider';

interface ShortcutsHelpModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

interface ShortcutGroup {
  title: string;
  items: ReadonlyArray<{ keys: string[]; label: string }>;
}

const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: 'Global & Workspace',
    items: [
      { keys: ['?'], label: 'Open or close keyboard shortcuts' },
      { keys: [','], label: 'Open or close Settings menu' },
      { keys: ['/', 'Ctrl+K'], label: 'Focus folder search filter' },
      { keys: ['B'], label: 'Collapse or expand sidebar' },
      { keys: ['V'], label: 'Toggle Gallery / List view' },
      { keys: ['R'], label: 'Refresh current listing' },
      { keys: ['U'], label: 'Upload files to current prefix' },
      { keys: ['Shift+N'], label: 'Create new folder' },
      { keys: ['Shift+P'], label: 'Manage S3 profiles' },
      { keys: ['Shift+I'], label: 'Inspect bucket permissions' },
      { keys: ['Esc'], label: 'Close topmost dialog or clear selection' },
    ],
  },
  {
    title: 'Grid & List Navigation',
    items: [
      { keys: ['↑', '↓', '←', '→'], label: 'Move item focus' },
      { keys: ['H', 'J', 'K', 'L'], label: 'Move item focus (Vim style)' },
      { keys: ['Home', 'End'], label: 'Focus first / last item on page' },
      { keys: ['Enter'], label: 'Open focused folder or preview media' },
      { keys: ['Backspace', 'Alt+↑'], label: 'Go up to parent folder' },
      { keys: ['Space', 'X'], label: 'Toggle selection on focused item' },
      { keys: ['Ctrl+A'], label: 'Select all objects on page' },
      { keys: ['Del'], label: 'Delete selected or focused item' },
    ],
  },
  {
    title: 'Pagination, Filters & Zoom',
    items: [
      { keys: ['1', '2', '3', '4', '5'], label: 'Filter: All / Photos / Videos / Audio / Files' },
      { keys: ['[', 'PgUp'], label: 'Previous Picasa page' },
      { keys: [']', 'PgDn'], label: 'Next Picasa page' },
      { keys: ['+', '-'], label: 'Increase / decrease thumbnail zoom (Gallery)' },
    ],
  },
  {
    title: 'Media Lightbox',
    items: [
      { keys: ['←', '→'], label: 'Previous / next media item' },
      { keys: ['Home', 'End'], label: 'First / last item on page' },
      { keys: ['I'], label: 'Toggle right-hand Inspector panel' },
      { keys: ['Shift+F'], label: 'Toggle bottom filmstrip' },
      { keys: ['+', '-', '0'], label: 'Zoom in / zoom out / fit image' },
      { keys: ['D'], label: 'Download active item' },
      { keys: ['Shift+T'], label: 'Edit object tags' },
      { keys: ['Shift+S'], label: 'Generate presigned URL' },
      { keys: ['Esc'], label: 'Close lightbox' },
    ],
  },
];

export function ShortcutsHelpModal({
  open,
  onClose,
  onOpenSettings,
}: ShortcutsHelpModalProps) {
  const { settings } = useSettings();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid="shortcuts-backdrop"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        data-testid="shortcuts-help-modal"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700/80 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Navigate folders, Picasa gallery pages, and media previews without leaving the keyboard
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="thin-scrollbar flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {!settings.enableKeyboardShortcuts && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <span>Keyboard shortcuts are currently disabled in Settings.</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/40 dark:text-amber-100"
              >
                <SlidersHorizontal className="h-3 w-3" />
                Enable in Settings
              </button>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {SHORTCUT_GROUPS.map((group) => (
              <section
                key={group.title}
                className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {group.title}
                </h3>
                <dl className="space-y-2">
                  {group.items.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-2"
                    >
                      <dt className="text-slate-700 dark:text-slate-200">{row.label}</dt>
                      <dd className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                        {row.keys.map((k) => (
                          <kbd
                            key={k}
                            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            {k}
                          </kbd>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Open Settings
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white hover:bg-sky-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
