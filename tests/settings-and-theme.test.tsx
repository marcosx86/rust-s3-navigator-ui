import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavItem } from '../src/api/client';
import App from '../src/App';
import { SettingsMenu } from '../src/components/SettingsMenu';
import {
  DEFAULT_UI_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SettingsProvider,
  parseStoredSettings,
} from '../src/components/SettingsProvider';
import { CUSTOM_THEMES, ThemeProvider, ThemeToggle } from '../src/components/ThemeProvider';
import { ToastProvider } from '../src/components/ToastProvider';
import { LightboxModal } from '../src/features/gallery/LightboxModal';
import type { ObjectActionGates } from '../src/features/gallery/MediaCard';
import type { CapabilityGate } from '../src/features/permissions/helpers';

const ALLOWED_GATE: CapabilityGate = {
  status: 'allowed',
  source: 'probe',
  reason: 'Allowed',
  isDenied: false,
  tooltip: 'Allowed [probe]',
};

const ALL_ALLOWED_GATES: ObjectActionGates = {
  read: ALLOWED_GATE,
  write: ALLOWED_GATE,
  copy: ALLOWED_GATE,
  move: ALLOWED_GATE,
  delete: ALLOWED_GATE,
  readTags: ALLOWED_GATE,
  writeTags: ALLOWED_GATE,
  presignGet: ALLOWED_GATE,
};

function makeMatchMediaMock(initialMatches = false) {
  let matches = initialMatches;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();

  const mql = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addListener: (cb: (e: MediaQueryListEvent) => void) => listeners.add(cb),
    removeListener: (cb: (e: MediaQueryListEvent) => void) => listeners.delete(cb),
    addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) =>
      listeners.add(cb),
    removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) =>
      listeners.delete(cb),
    dispatchEvent: () => true,
  } as unknown as MediaQueryList;

  return {
    mql,
    setSystemDark(next: boolean) {
      matches = next;
      const evt = { matches: next, media: '(prefers-color-scheme: dark)' } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(evt);
      }
    },
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installWorkspaceFetchMock(totalItems = 60) {
  const items: NavItem[] = Array.from({ length: 4 }, (_, idx) => ({
    kind: 'object',
    key: `photo-${idx + 1}.jpg`,
    name: `photo-${idx + 1}.jpg`,
    size: 1024 * (idx + 1),
    media_kind: 'image',
  }));

  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/api/v1/system/capabilities')) {
      return makeJsonResponse({ version: '0.1.0', ffmpeg_available: true, transcode_enabled: false });
    }
    if (url.includes('/api/v1/profiles') && !url.includes('/buckets')) {
      return makeJsonResponse({
        default_profile_id: 'p1',
        profiles: [
          {
            id: 'p1',
            name: 'Local S3',
            endpoint_url: 'http://localhost:9000',
            region: 'us-east-1',
            anonymous: false,
            force_path_style: true,
            allow_insecure_tls: false,
            default_bucket: 'media',
            source: 'config_file',
            is_default: true,
            overridden_fields: {},
          },
        ],
      });
    }
    if (url.includes('/buckets') && !url.includes('/media/') && !url.includes('/objects') && !url.includes('/permissions')) {
      return makeJsonResponse({
        buckets: [{ name: 'media', access: 'discovered' }],
        list_buckets_denied: false,
      });
    }
    if (url.includes('/permissions')) {
      return makeJsonResponse({
        profile_id: 'p1',
        bucket: 'media',
        prefix: '',
        effective_prefix: '',
        summary_badge: 'read-write',
        policy_evaluated: false,
        acl_evaluated: false,
        write_probe_executed: false,
        evaluated_at: new Date().toISOString(),
        capabilities: {},
      });
    }
    if (url.includes('/objects')) {
      return makeJsonResponse({
        effective_prefix: '',
        breadcrumbs: [{ label: 'media', prefix: '' }],
        items,
        pagination: {
          mode: 'indexed',
          page: 1,
          per_page: 48,
          total_items: totalItems,
          total_pages: 2,
          has_prev: false,
          has_next: true,
          pages: [1, 2],
        },
      });
    }
    if (url.includes('/media/metadata')) {
      return makeJsonResponse({ width: 1200, height: 800, format: 'jpeg' });
    }
    if (url.includes('/object/metadata')) {
      return makeJsonResponse({ size: 2048, content_type: 'image/jpeg' });
    }
    if (url.includes('/object/tags')) {
      return makeJsonResponse({ tags: [] });
    }
    return makeJsonResponse({});
  });
}

describe('Settings Menu & 3-State Theme', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.matchMedia = originalMatchMedia;
  });

  it('defaults theme to system, tracks OS matchMedia changes, and cycles system -> light -> dark -> system', async () => {
    const user = userEvent.setup();
    const mm = makeMatchMediaMock(false);
    window.matchMedia = vi.fn().mockImplementation(() => mm.mql);

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const toggle = screen.getByTestId('theme-toggle');
    expect(toggle).toHaveAttribute('data-theme-mode', 'system');
    expect(document.documentElement).not.toHaveClass('dark');

    // OS switches to dark while in system mode
    act(() => {
      mm.setSystemDark(true);
    });
    expect(document.documentElement).toHaveClass('dark');

    // Cycle: system -> light
    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'light');
    expect(document.documentElement).not.toHaveClass('dark');
    expect(localStorage.getItem('s3nav-theme')).toBe('light');

    // Cycle: light -> dark
    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'dark');
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('s3nav-theme')).toBe('dark');

    // Cycle: dark -> system (currently OS is dark)
    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'system');
    expect(document.documentElement).toHaveClass('dark');
    expect(localStorage.getItem('s3nav-theme')).toBe('system');
  });

  it('renders hovering Settings menu with drop-shadow and 50% faded backdrop, persists knobs, and resets cleanly', async () => {
    const user = userEvent.setup();
    const mm = makeMatchMediaMock(false);
    window.matchMedia = vi.fn().mockImplementation(() => mm.mql);
    const onClose = vi.fn();

    render(
      <ThemeProvider>
        <SettingsProvider>
          <ThemeToggle />
          <SettingsMenu open onClose={onClose} onOpenShortcuts={vi.fn()} />
        </SettingsProvider>
      </ThemeProvider>,
    );

    const backdrop = screen.getByTestId('settings-backdrop');
    const dialog = screen.getByTestId('settings-menu');
    expect(backdrop.className).toContain('bg-slate-950/50');
    expect(dialog.className).toContain('shadow-2xl');

    // Switch theme via Settings -> synchronizes with ThemeToggle
    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(screen.getByTestId('theme-toggle')).toHaveAttribute('data-theme-mode', 'dark');

    // Change inspector behavior & pagination position
    await user.selectOptions(
      screen.getByLabelText('Inspect panel state while navigating media'),
      'always_hide',
    );
    await user.click(screen.getByRole('button', { name: 'Top' }));

    const stored = parseStoredSettings(localStorage.getItem(SETTINGS_STORAGE_KEY));
    expect(stored.inspectorOnNavigate).toBe('always_hide');
    expect(stored.paginationPosition).toBe('top');

    // Reset to defaults restores settings and system theme
    await user.click(screen.getByRole('button', { name: /Reset to defaults/i }));
    expect(screen.getByTestId('theme-toggle')).toHaveAttribute('data-theme-mode', 'system');
    expect(parseStoredSettings(localStorage.getItem(SETTINGS_STORAGE_KEY))).toEqual(
      DEFAULT_UI_SETTINGS,
    );

    // Clicking backdrop closes menu
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Escape closes menu
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('repositions Picasa pagination panel between Top and Bottom via Settings', async () => {
    const user = userEvent.setup();
    installWorkspaceFetchMock(60);

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <App />
      </QueryClientProvider>,
    );

    const grid = await screen.findByTestId('picasa-gallery-grid');
    const pagination = await screen.findByRole('navigation', { name: 'Picasa pagination' });

    // Default is Bottom: grid precedes pagination in DOM order
    expect(
      Boolean(grid.compareDocumentPosition(pagination) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);

    // Open Settings and switch Pagination panel position to Top
    await user.click(screen.getByTestId('open-settings-button'));
    await user.click(screen.getByRole('button', { name: 'Top' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));

    const updatedGrid = screen.getByTestId('picasa-gallery-grid');
    const updatedPagination = screen.getByRole('navigation', { name: 'Picasa pagination' });
    expect(
      Boolean(
        updatedPagination.compareDocumentPosition(updatedGrid) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
  });

  it('honors Inspect panel state while navigating media (keep_last / always_show / always_hide) and lightbox knobs', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/media/metadata')) {
        return makeJsonResponse({ width: 800, height: 600, format: 'jpeg' });
      }
      if (url.includes('/object/metadata')) {
        return makeJsonResponse({ size: 1024, content_type: 'image/jpeg' });
      }
      return makeJsonResponse({ tags: [] });
    });

    const items: NavItem[] = [
      { kind: 'object', key: 'a.jpg', name: 'a.jpg', size: 100, media_kind: 'image' },
      { kind: 'object', key: 'b.jpg', name: 'b.jpg', size: 200, media_kind: 'image' },
    ];

    const renderLightbox = (activeIndex: number) => (
      <QueryClientProvider client={makeQueryClient()}>
        <ThemeProvider>
          <SettingsProvider>
            <ToastProvider>
              <SettingsMenu open onClose={vi.fn()} onOpenShortcuts={vi.fn()} />
              <LightboxModal
                profileId="p1"
                bucket="media"
                activeItem={items[activeIndex]}
                pageMediaItems={items}
                gates={ALL_ALLOWED_GATES}
                onSelectItem={vi.fn()}
                onClose={vi.fn()}
                onOpenTags={vi.fn()}
                onOpenPresign={vi.fn()}
              />
            </ToastProvider>
          </SettingsProvider>
        </ThemeProvider>
      </QueryClientProvider>
    );

    // Case 1: keep_last -> closing inspector on a.jpg keeps it closed on b.jpg
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_UI_SETTINGS,
        inspectorOnNavigate: 'keep_last',
        lastInspectorOpen: true,
      }),
    );
    const view = render(renderLightbox(0));
    expect(screen.getByTestId('lightbox-inspector')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Inspector/i }));
    expect(screen.queryByTestId('lightbox-inspector')).not.toBeInTheDocument();

    view.rerender(renderLightbox(1));
    expect(screen.queryByTestId('lightbox-inspector')).not.toBeInTheDocument();
    view.unmount();

    // Case 2: always_show -> even after hiding on a.jpg, b.jpg opens inspector again
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_UI_SETTINGS,
        inspectorOnNavigate: 'always_show',
        lastInspectorOpen: false,
      }),
    );
    const view2 = render(renderLightbox(0));
    expect(screen.getByTestId('lightbox-inspector')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Inspector/i }));
    expect(screen.queryByTestId('lightbox-inspector')).not.toBeInTheDocument();
    view2.rerender(renderLightbox(1));
    await waitFor(() => {
      expect(screen.getByTestId('lightbox-inspector')).toBeInTheDocument();
    });
    view2.unmount();

    // Case 3: always_hide + hidden filmstrip + GPS default + keep zoom
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_UI_SETTINGS,
        inspectorOnNavigate: 'always_hide',
        lightboxFilmstrip: 'hidden',
        includeExifGpsByDefault: true,
        imageZoomOnNavigate: 'keep',
      }),
    );
    const view3 = render(renderLightbox(0));
    expect(screen.queryByTestId('lightbox-inspector')).not.toBeInTheDocument();
    expect(screen.queryByTestId('lightbox-filmstrip')).not.toBeInTheDocument();

    // Zoom in on item 0 -> navigate to item 1 -> zoom persists at 125%
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    view3.rerender(renderLightbox(1));
    expect(screen.getByText('125%')).toBeInTheDocument();

    // Open inspector manually -> GPS checkbox defaults to checked
    await user.click(screen.getByRole('button', { name: /Inspector/i }));
    expect(screen.getByLabelText('Include EXIF GPS coordinates')).toBeChecked();
  });

  it('supports all 10 Settings-only color themes (including Neon Light and Neon Dark) while keeping top-bar ThemeToggle strictly on system/light/dark cycle', async () => {
    const user = userEvent.setup();
    const mm = makeMatchMediaMock(false);
    window.matchMedia = vi.fn().mockImplementation(() => mm.mql);

    render(
      <ThemeProvider>
        <SettingsProvider>
          <ThemeToggle />
          <SettingsMenu open onClose={vi.fn()} onOpenShortcuts={vi.fn()} />
        </SettingsProvider>
      </ThemeProvider>,
    );

    const toggle = screen.getByTestId('theme-toggle');

    // All 10 custom themes are selectable in Settings, including Neon Dark and Neon Light
    expect(CUSTOM_THEMES).toHaveLength(10);
    expect(screen.getByTestId('theme-option-neon-dark')).toBeInTheDocument();
    expect(screen.getByTestId('theme-option-neon-light')).toBeInTheDocument();
    for (const meta of CUSTOM_THEMES) {
      const btn = screen.getByTestId(`theme-option-${meta.id}`);
      await user.click(btn);

      expect(btn).toHaveAttribute('aria-pressed', 'true');
      expect(document.documentElement.getAttribute('data-theme')).toBe(meta.id);
      expect(localStorage.getItem('s3nav-theme')).toBe(meta.id);
      expect(toggle).toHaveAttribute('data-theme-mode', meta.id);

      if (meta.polarity === 'dark') {
        expect(document.documentElement).toHaveClass('dark');
      } else {
        expect(document.documentElement).not.toHaveClass('dark');
      }
    }

    // Select a dark custom theme ('nord') then click top-bar ThemeToggle -> switches to 'system' and cycles only system -> light -> dark -> system
    await user.click(screen.getByTestId('theme-option-nord'));
    expect(document.documentElement.getAttribute('data-theme')).toBe('nord');
    expect(document.documentElement).toHaveClass('dark');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'system');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    expect(document.documentElement).not.toHaveClass('dark');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'light');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'dark');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    expect(document.documentElement).toHaveClass('dark');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('data-theme-mode', 'system');

    // Select a light custom theme ('paper') then Reset to defaults -> restores system & clears data-theme
    await user.click(screen.getByTestId('theme-option-paper'));
    expect(document.documentElement.getAttribute('data-theme')).toBe('paper');
    expect(document.documentElement).not.toHaveClass('dark');

    await user.click(screen.getByRole('button', { name: /Reset to defaults/i }));
    expect(toggle).toHaveAttribute('data-theme-mode', 'system');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    expect(localStorage.getItem('s3nav-theme')).toBe('system');
  });
});
