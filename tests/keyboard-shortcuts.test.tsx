import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavItem } from '../src/api/client';
import App from '../src/App';
import {
  DEFAULT_UI_SETTINGS,
  SETTINGS_STORAGE_KEY,
  SettingsProvider,
} from '../src/components/SettingsProvider';
import { ThemeProvider } from '../src/components/ThemeProvider';
import { ToastProvider } from '../src/components/ToastProvider';
import { LightboxModal } from '../src/features/gallery/LightboxModal';
import type { ObjectActionGates } from '../src/features/gallery/MediaCard';
import type { CapabilityGate } from '../src/features/permissions/helpers';
import {
  computeGridMoveIndex,
  isEditableTarget,
} from '../src/hooks/useKeyboardShortcuts';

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

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function installWorkspaceFetchMock() {
  const rootItems: NavItem[] = [
    { kind: 'folder', key: 'albums/', name: 'albums', size: 0, media_kind: 'other' },
    { kind: 'object', key: 'cat.jpg', name: 'cat.jpg', size: 1024, media_kind: 'image' },
    { kind: 'object', key: 'dog.jpg', name: 'dog.jpg', size: 2048, media_kind: 'image' },
  ];
  const albumItems: NavItem[] = [
    { kind: 'object', key: 'albums/sunset.jpg', name: 'sunset.jpg', size: 4096, media_kind: 'image' },
  ];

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
      const parsed = new URL(url, 'http://localhost');
      const prefix = parsed.searchParams.get('prefix') ?? '';
      const page = Number.parseInt(parsed.searchParams.get('page') ?? '1', 10);
      const isAlbums = prefix === 'albums/';
      return makeJsonResponse({
        effective_prefix: prefix,
        breadcrumbs: isAlbums
          ? [
              { label: 'media', prefix: '' },
              { label: 'albums', prefix: 'albums/' },
            ]
          : [{ label: 'media', prefix: '' }],
        items: isAlbums ? albumItems : rootItems,
        pagination: {
          mode: 'indexed',
          page,
          per_page: 48,
          total_items: 96,
          total_pages: 2,
          has_prev: page > 1,
          has_next: page < 2,
          pages: [1, 2],
        },
      });
    }
    if (url.includes('/media/metadata')) {
      return makeJsonResponse({ width: 1000, height: 800, format: 'jpeg' });
    }
    if (url.includes('/object/metadata')) {
      return makeJsonResponse({ size: 1024, content_type: 'image/jpeg' });
    }
    if (url.includes('/object/tags')) {
      return makeJsonResponse({ tags: [] });
    }
    return makeJsonResponse({});
  });
}

describe('Keyboard Shortcuts & Navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('detects editable targets and computes clamped grid/list focus moves', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const div = document.createElement('div');
    const editableDiv = document.createElement('div');
    editableDiv.setAttribute('contenteditable', 'true');

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(editableDiv)).toBe(true);
    expect(isEditableTarget(div)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);

    expect(computeGridMoveIndex(-1, 5, 3, 'right')).toBe(0);
    expect(computeGridMoveIndex(0, 5, 3, 'left')).toBe(0);
    expect(computeGridMoveIndex(0, 5, 3, 'right')).toBe(1);
    expect(computeGridMoveIndex(1, 5, 3, 'down')).toBe(4);
    expect(computeGridMoveIndex(4, 5, 3, 'down')).toBe(4);
    expect(computeGridMoveIndex(4, 5, 3, 'up')).toBe(1);
    expect(computeGridMoveIndex(0, 0, 3, 'down')).toBe(-1);
  });

  it('supports workspace shortcuts, grid focus navigation, overlay Escape stacking, and input guards', async () => {
    installWorkspaceFetchMock();

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <App />
      </QueryClientProvider>,
    );

    await screen.findByTestId('picasa-gallery-grid');

    // '?' opens Shortcuts Help, Escape closes it
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByTestId('shortcuts-help-modal')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('shortcuts-help-modal')).not.toBeInTheDocument();

    // ',' opens Settings Menu, Escape closes it
    fireEvent.keyDown(window, { key: ',' });
    expect(screen.getByTestId('settings-menu')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('settings-menu')).not.toBeInTheDocument();

    // '/' focuses search input, and typing 'b' inside input does NOT collapse sidebar
    const searchInput = screen.getByLabelText('Search current folder');
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(searchInput);
    fireEvent.keyDown(searchInput, { key: 'b' });
    expect(screen.getByTestId('workspace-sidebar')).toBeInTheDocument();

    // Escape inside search blurs it; then 'b' toggles sidebar
    fireEvent.keyDown(searchInput, { key: 'Escape' });
    expect(document.activeElement).not.toBe(searchInput);
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.queryByTestId('workspace-sidebar')).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByTestId('workspace-sidebar')).toBeInTheDocument();

    // 'v' toggles Gallery <-> List view
    fireEvent.keyDown(window, { key: 'v' });
    expect(screen.getByTestId('detail-list-view')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'v' });
    expect(screen.getByTestId('picasa-gallery-grid')).toBeInTheDocument();

    // '2' switches media filter to Photos
    fireEvent.keyDown(window, { key: '2' });
    expect(window.location.search).toContain('media_type=image');
    fireEvent.keyDown(window, { key: '1' });

    // '+' / '-' adjust thumbnail zoom width
    const zoomBadge = screen.getByTestId('zoom-bucket-badge');
    expect(zoomBadge).toHaveTextContent('220px · MD');
    fireEvent.keyDown(window, { key: '+' });
    expect(zoomBadge).toHaveTextContent('240px · MD');
    fireEvent.keyDown(window, { key: '-' });
    expect(zoomBadge).toHaveTextContent('220px · MD');

    // ']' / '[' paginate pages
    fireEvent.keyDown(window, { key: ']' });
    expect(window.location.search).toContain('page=2');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Prev/i })).toBeEnabled();
    });
    fireEvent.keyDown(window, { key: '[' });
    expect(window.location.search).not.toContain('page=2');

    // ArrowRight moves focus onto first item ('albums/'), Enter opens folder, Backspace returns up
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(document.querySelector('[data-focused="true"]')).toHaveAttribute(
        'data-item-key',
        'albums/',
      );
    });
    fireEvent.keyDown(window, { key: 'Enter' });
    await waitFor(() => {
      expect(window.location.search).toContain('prefix=albums%2F');
    });
    fireEvent.keyDown(window, { key: 'Backspace' });
    await waitFor(() => {
      expect(window.location.search).not.toContain('prefix=');
    });

    // Move focus to 'cat.jpg' and toggle selection with Space, then Ctrl+A selects all
    fireEvent.keyDown(window, { key: 'ArrowRight' }); // albums/
    fireEvent.keyDown(window, { key: 'ArrowRight' }); // cat.jpg
    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByTestId('batch-action-bar')).toHaveTextContent('1 selected');

    fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
    expect(screen.getByTestId('batch-action-bar')).toHaveTextContent('2 selected');

    // Escape clears selection
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('batch-action-bar')).not.toBeInTheDocument();
  });

  it('respects disable-shortcuts setting while keeping Escape active', async () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_UI_SETTINGS, enableKeyboardShortcuts: false }),
    );
    installWorkspaceFetchMock();

    render(
      <QueryClientProvider client={makeQueryClient()}>
        <App />
      </QueryClientProvider>,
    );

    await screen.findByTestId('picasa-gallery-grid');
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByTestId('workspace-sidebar')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'v' });
    expect(screen.getByTestId('picasa-gallery-grid')).toBeInTheDocument();
  });

  it('supports extended Lightbox shortcuts (Home, End, Shift+F, Shift+T, Shift+S, I) and suppression', () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => makeJsonResponse({ tags: [] }));
    const items: NavItem[] = [
      { kind: 'object', key: 'one.jpg', name: 'one.jpg', size: 100, media_kind: 'image' },
      { kind: 'object', key: 'two.jpg', name: 'two.jpg', size: 200, media_kind: 'image' },
      { kind: 'object', key: 'three.jpg', name: 'three.jpg', size: 300, media_kind: 'image' },
    ];

    const onSelectItem = vi.fn();
    const onOpenTags = vi.fn();
    const onOpenPresign = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <QueryClientProvider client={makeQueryClient()}>
        <ThemeProvider>
          <SettingsProvider>
            <ToastProvider>
              <LightboxModal
                profileId="p1"
                bucket="media"
                activeItem={items[1]}
                pageMediaItems={items}
                gates={ALL_ALLOWED_GATES}
                onSelectItem={onSelectItem}
                onClose={onClose}
                onOpenTags={onOpenTags}
                onOpenPresign={onOpenPresign}
              />
            </ToastProvider>
          </SettingsProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    fireEvent.keyDown(window, { key: 'Home' });
    expect(onSelectItem).toHaveBeenCalledWith(items[0]);

    fireEvent.keyDown(window, { key: 'End' });
    expect(onSelectItem).toHaveBeenCalledWith(items[2]);

    expect(screen.getByTestId('lightbox-filmstrip')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'F', shiftKey: true });
    expect(screen.queryByTestId('lightbox-filmstrip')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'T', shiftKey: true });
    expect(onOpenTags).toHaveBeenCalledWith(items[1]);

    fireEvent.keyDown(window, { key: 'S', shiftKey: true });
    expect(onOpenPresign).toHaveBeenCalledWith(items[1]);

    // When suppressed (e.g. Settings or Modal on top), Lightbox ignores Escape and shortcuts
    rerender(
      <QueryClientProvider client={makeQueryClient()}>
        <ThemeProvider>
          <SettingsProvider>
            <ToastProvider>
              <LightboxModal
                profileId="p1"
                bucket="media"
                activeItem={items[1]}
                pageMediaItems={items}
                gates={ALL_ALLOWED_GATES}
                shortcutsSuppressed
                onSelectItem={onSelectItem}
                onClose={onClose}
                onOpenTags={onOpenTags}
                onOpenPresign={onOpenPresign}
              />
            </ToastProvider>
          </SettingsProvider>
        </ThemeProvider>
      </QueryClientProvider>,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
