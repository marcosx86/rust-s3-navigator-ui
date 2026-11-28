# `specs/01-navigator-and-picasa-gallery.md` — Web UI Navigator, Profiles, Permissions & Picasa Gallery

> **Status:** Implemented.

## 1. Purpose & Owned Files

Defines the Web UI workspace for S3 profile management, 3-layer permission inspection and inline gating, bucket/prefix navigation, classic Google Picasa numbered pagination and thumbnail zoom slider, media lightbox with filmstrip and EXIF panel, and gated upload/object management workflows.

### Owned Files
- **App Shell & Styling:** `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`
- **API & URL Sync:** `src/api/client.ts`, `src/api/errors.ts`, `src/hooks/{useBrowserUrlState,useKeyboardShortcuts}.ts`
- **Shared Primitives:** `src/components/{Modal,SettingsMenu,SettingsProvider,ShortcutsHelpModal,ThemeProvider,ToastProvider}.tsx`, `src/components/format.ts`
- **Profiles:** `src/features/profiles/{ProfileSwitcher,ProfileForm,ProfileDrawer}.tsx`
- **Permissions:** `src/features/permissions/{helpers.ts,PermissionBadge.tsx,PermissionsDrawer.tsx}`
- **Browser & Object Modals:** `src/features/browser/{Sidebar,WorkspaceHeader,ActionBar,DetailListView,ObjectModals}.tsx`
- **Picasa Gallery & Lightbox:** `src/features/gallery/{zoom.ts,PicasaZoomSlider.tsx,PicasaPaginationBar.tsx,FolderCollageCard.tsx,MediaCard.tsx,PicasaGalleryGrid.tsx,LightboxModal.tsx}`
- **Uploads:** `src/features/uploads/{useUploadManager.ts,UploadQueuePanel.tsx}`
- **Automated Tests:** `tests/{picasa-pagination,zoom-slider,permissions-gating,profile-form,settings-and-theme,keyboard-shortcuts}.test.tsx`, `e2e/helpers/mock-s3.ts`, `e2e/navigator-gallery.spec.ts`

---

## 2. API Layer, Error Interceptor & URL State

1. **Client Construction (`src/api/client.ts`):**
   - `getApiBaseUrl()` reads `import.meta.env.VITE_API_BASE_URL || ''`; `getClientBaseUrl()` resolves an absolute base URL (`window.location.origin` fallback to `http://localhost` for jsdom tests) while passing `fetch: (request) => globalThis.fetch(request)` so test spies intercept dynamically.
   - Exports `unwrapApiResult()`, OpenAPI schema types, and query-parameter URL builders (`buildThumbnailUrl`, `buildPreviewUrl`, `buildDownloadUrl`, `buildVideoStreamUrl`).
   - Attaches a response middleware intercepting `403 S3_ACCESS_DENIED`, extracting `{ profileId, bucket }` from the request path, emitting `onAccessDenied` events, invalidating `['permissions', profileId, bucket]` and `['objects', profileId, bucket]`, and surfacing an error toast with backend `message` and `action`.
2. **Error Parsing (`src/api/errors.ts`):** `parseApiError()` and `toApiError()` unwrap backend `ErrorEnvelope` JSON (`{ error: { code, message, retryable, details, action } }`) cleanly across `fetch` and `XMLHttpRequest`.
3. **URL Query Synchronization (`src/hooks/useBrowserUrlState.ts`):**
   - Bidirectionally syncs `profile`, `bucket`, `prefix`, `page` (default `1`), `per_page` (`24 | 48 | 96 | 192`, default `48`), `sort` (`name | last_modified | size | type`, default `name`), `order` (`asc | desc`, default `asc`), `search`, `media_type` (`all | image | video | audio | other`, default `all`), `view` (`gallery | list`, default `gallery`), and lightbox `item` via `history.pushState` / `replaceState` and `popstate`.

---

## 3. Workspace Layout, Theme, Settings & Keyboard Navigation

- **Theme (`index.html`, `ThemeProvider.tsx`, `src/index.css`):** Inline script in `index.html` applies `.dark` and `data-theme` before first paint using `localStorage['s3nav-theme']` (`system | light | dark` or one of 10 Settings-only themes) and OS `prefers-color-scheme`. `ThemeProvider` listens to `matchMedia('(prefers-color-scheme: dark)')` changes in `system` mode; the top-bar `ThemeToggle` strictly cycles `system -> light -> dark -> system` (displaying a `Palette` icon with the active theme name when a custom theme is selected and returning to `system` on click). Ten Settings-only color palettes (5 Dark: `oled` Midnight OLED, `nord` Nord Frost, `dracula` Dracula Studio, `tokyo-night` Tokyo Night, `neon-dark` Neon Dark; 5 Light: `paper` Warm Paper, `solarized-light` Solarized Light, `sage` Sage Botanical, `rose` Rose Quartz, `neon-light` Neon Light) override Tailwind v4 surface and accent tokens via `html[data-theme="<id>"]` blocks in `src/index.css`.
- **Hovering Settings Menu (`SettingsProvider.tsx`, `SettingsMenu.tsx`):** Persists UI preferences under `localStorage['s3nav-settings']` inside a floating `shadow-2xl` dialog over a 50% faded backdrop (`bg-slate-950/50 backdrop-blur-xs`). Configurable knobs include:
  - **Appearance & Layout:** UI Theme (`System` / `Light` / `Dark`), Default View Mode (`Gallery` / `List`), Default Items Per Page (`24` / `48` / `96` / `192`), Pagination Panel Position (`Top` / `Bottom`, default `Bottom`), and Sidebar Startup State (`Remember last` / `Always expanded` / `Always collapsed`).
  - **Gallery:** Remember Thumbnail Zoom Width (`On` / `Off`), Thumbnail Fit Mode (`Fill (crop)` / `Fit (full)`), and Folder Cover Collages (`On` / `Off`).
  - **Media Lightbox & Inspector:** Inspect Panel State While Navigating Media (`Keep last state` / `Always show` / `Always hide`, default `Keep last state` starting open), Lightbox Filmstrip (`Auto` / `Hidden`), Include EXIF GPS by Default (`Off` / `On`), and Image Zoom on Navigate (`Reset to fit` / `Keep zoom level`).
  - **Navigation & Shortcuts:** Enable Keyboard Shortcuts (`On` / `Off`), Show Shortcut Hints (`On` / `Off`), Shortcuts Help link, and Reset to Defaults.
- **Collapsible Sidebar (`Sidebar.tsx`):** Profile switcher + `Manage Profiles` trigger, discovered buckets list, **Direct bucket name** fallback input (when `list_buckets` is restricted/empty), active prefix subfolders, and clickable [`PermissionBadge`](../src/features/permissions/PermissionBadge.tsx).
- **Workspace Header (`WorkspaceHeader.tsx`):** Path breadcrumbs, debounced (`220ms`) search filter with clear button and `/` hint, media filter pills (`All`, `Photos`, `Videos`, `Audio`, `Files`), sort field/order toggle, `Gallery` / `List` view switch, Refresh button, 3-state `ThemeToggle`, Keyboard Shortcuts (`?`) button, and Settings (`,`) button.
- **Keyboard Navigation (`useKeyboardShortcuts.ts`, `ShortcutsHelpModal.tsx`):** Ignores editable targets (`INPUT`, `TEXTAREA`, `SELECT`, `contentEditable`), suppresses workspace shortcuts while overlays/lightbox are open (avoiding collisions with [`specs/02`](02-youtube-grade-video-player.md)), supports column-aware grid / list focus (`Arrow` keys, `H`/`J`/`K`/`L`, `Home`/`End`, `Enter`, `Space`/`X`, `Ctrl/Cmd+A`, `Delete`), folder/page/zoom navigation (`Backspace`/`Alt+↑`, `[`/`]`/`PageUp`/`PageDown`, `+`/`-`), global toggles (`/`, `Ctrl/Cmd+K`, `B`, `V`, `R`, `1`–`5`, `U`, `Shift+N`, `Shift+P`, `Shift+I`, `,`, `?`), and layered `Escape` dismissal.
- **Action Bar & Views (`ActionBar.tsx`, `DetailListView.tsx`):** `Upload` button + hidden `[data-testid="file-upload-input"]`, `New Folder`, `Select all`, and multi-select batch toolbar (`Download`, `Move`, `Copy`, `Delete`). List view renders sortable table columns with inline checkboxes, focus ring, and action buttons.

---

## 4. Persistent S3 Profile Manager

- **`ProfileSwitcher.tsx` & `ProfileDrawer.tsx`:** Switches active profile, creates/edits/deletes profiles persisted atomically to backend `config.toml`, promotes a profile as default (`POST .../default`), and displays `CLI` / `ENV` / `.env` / `Config File` source labels.
- **`ProfileForm.tsx`:**
  - **Presets:** `AWS S3`, `MinIO Local`, `Cloudflare R2`, `Custom S3`.
  - **Core Connection:** Name, Endpoint URL, Region, Access Mode (`Credentials` vs `Anonymous Public`), Access Key ID, write-only Secret Access Key (`"•••••••• (unchanged — leave blank to keep)"` placeholder when editing), and optional Session Token.
  - **S3 Compatibility & Network (Collapsible):** `Force Path-Style`, `Request Checksum Calculation` / `Response Checksum Validation` (`when_required` / `when_supported`), `Custom CA Bundle Path`, `Allow Insecure TLS` (with security warning), `Root Prefix`, `Default Bucket`, `Connect Timeout`, `Read Timeout`, `Max Retries`, `Presign TTL`, and `Set as default profile`.
  - **Override & Secret Behavior:** Inline `CLI` / `ENV` / `.env` override badges warn when runtime flags shadow `config.toml`; `Test Connection` calls `POST /api/v1/profiles/test-adhoc` passing `reuse_secret_from_profile_id` when secret is blank; `PUT` omits blank `secret_access_key` and `session_token` so stored secrets are preserved.

---

## 5. Permissions Inspector & Inline Gating

- **Gating Helper (`src/features/permissions/helpers.ts`):** Computes `CapabilityGate` (`allowed`, `unknown`, `denied`) and exact tooltip (`"${reason} (${source})"`) from `BucketPermissionReport` capabilities, feeding `ActionBar`, `DetailListView`, `FolderCollageCard`, `MediaCard`, `ObjectModals`, and `LightboxModal`. Denied actions render disabled (`disabled` + `aria-disabled`) while `unknown` stays interactive for passive `403` learning.
- **Inspector Drawer (`PermissionsDrawer.tsx`):**
  - Displays grouped capability chips (`Service & Bucket`, `Read Operations`, `Write & Mutate`) with color-coded status, source, and reason.
  - **"Test Write Permissions":** Executes `POST .../permissions/probe` with `include_write_probe: true, force_refresh: true` and updates cached permission state immediately.
  - **Policy & ACL Tabs:** Queries `GET .../policy` and `GET .../acl` on demand to inspect raw IAM JSON policies and ACL grants.

---

## 6. Classic Google Picasa Gallery, Pagination & Lightbox

1. **Numbered Picasa Pagination (`PicasaPaginationBar.tsx`):** Renders `« Prev` / numbered buttons with `…` ellipses / `Next »`, `"Showing X–Y of N items"` (or `"M+ (bookmarked)"` when total is estimated/truncated), **Items per page** selector (`24`, `48`, `96`, `192`), and **Jump to page** input, positioned at **Top** or **Bottom** per Settings (`paginationPosition`, default `Bottom`).
2. **Continuous Zoom Slider (`zoom.ts`, `PicasaZoomSlider.tsx`, `PicasaGalleryGrid.tsx`):**
   - Range `120px`–`360px` (step `2`, default `220px`) smoothly resizing responsive CSS grid card tracks via `gridTemplateColumns`.
   - Maps width into 3 cache-aligned thumbnail size buckets (`cardWidthToThumbSize()`): `<= 190 -> sm`, `191..310 -> md`, `> 310 -> lg`, preventing thumbnail URL churn during small drags.
3. **Album Folder Collages & Media Cards (`FolderCollageCard.tsx`, `MediaCard.tsx`):**
   - `IntersectionObserver` defers offscreen folder-cover and thumbnail requests (`200px`/`250px` rootMargin).
   - Folder cards fetch `GET .../media/folder-cover` and render up to a 2x2 photo collage or fallback folder icon plus recursive delete guard button.
   - Media cards preserve image key resets cleanly, display media badge (`IMAGE`/`VIDEO`/`AUDIO`), selection toggle, and contextual menu (`Preview`, `Download`, `Tags`, `Rename / Move`, `Copy`, `Presign URL`, `Delete`).
4. **Lightbox Modal & Filmstrip (`LightboxModal.tsx`):**
   - Synced with `?item=<key>`, keyed on `activeItem.key` (`LightboxContent`) to reset zoom/pan cleanly when switching items.
   - **Images:** Renders `/media/preview` with mouse wheel zoom (`0.25x`–`5x`), drag-to-pan, zoom buttons, and fit (`0`).
   - **Videos (temporary pre-`specs/02` bridge):** Renders native `<video controls playsInline preload="metadata" poster={thumbnail_lg} src={/video/stream} />` until the dedicated YouTube-grade player (`specs/02`) replaces it.
   - **Audio / Other:** Renders `<audio controls>` or metadata summary card.
   - **Filmstrip & Inspector:** Horizontally scrollable bottom strip of `sm` page thumbnails (configurable via `lightboxFilmstrip` and `Shift+F`), keyboard navigation (`←`/`→`, `Home`/`End`, `Escape`, `I`, `+`/`-`, `0`, `D`, `Shift+F`, `Shift+T`, `Shift+S`), and collapsible right Inspector whose state across media switches honors `inspectorOnNavigate` (`keep_last` / `always_show` / `always_hide`), showing Media & EXIF camera fields (with opt-in `Include EXIF GPS coordinates` query toggle and configurable default), S3 headers/ETag, editable tags button, presign action, and bucket permission summary. Image zoom across navigation honors `imageZoomOnNavigate` (`reset` / `keep`).

---

## 7. Drag-and-Drop Uploads & Object Modals

- **Upload Manager (`useUploadManager.ts`, `UploadQueuePanel.tsx`):**
  - Supports workspace drag-and-drop onto active prefix (blocked with warning toast when `write_object` is denied) and file picker uploads.
  - Files `<= 16 MiB` upload via single XHR `PUT .../object?key=...`; files `> 16 MiB` automatically initiate multipart upload, split into `8 MiB` parts across 3 concurrent XHR workers, complete multipart upload, and abort server-side on cancel; floating queue shows bytes, throughput, retry, cancel, and dismiss actions.
- **Object Modals (`ObjectModals.tsx`):** Supports `New Folder`, `Copy Object` (`overwrite` toggle), `Rename / Move Object`, `Single / Batch Delete`, `Delete Folder Recursively` (requires typing exact `prefix` to enable submit), `Object Tags` editor (up to 10 key/value pairs with `write_object_tags` gating), and `Generate Presigned URL` (`GET`/`PUT`, TTL presets `5m`–`24h`, one-click copy).

---

## 8. Implemented Automated Test Coverage

1. **`tests/picasa-pagination.test.tsx`:** Verifies numbered buttons, ellipses, `per_page` change resetting to page 1, URL parameter parsing/roundtrip, and bookmarked `"+"` count formatting.
2. **`tests/zoom-slider.test.tsx`:** Verifies `120–360px` threshold mapping (`sm`/`md`/`lg`) and DOM/URL stability across intra-bucket slider drags.
3. **`tests/permissions-gating.test.tsx`:** Verifies action-bar and media-card disabled states & tooltips across read-only vs read-write vs list-only fixtures, plus `emitAccessDenied` listener notifications.
4. **`tests/profile-form.test.tsx`:** Verifies `CLI`/`ENV`/`.env` override badges, `POST /api/v1/profiles/test-adhoc` passing `reuse_secret_from_profile_id`, and blank secret omission on `PUT`.
5. **`tests/settings-and-theme.test.tsx`:** Verifies 3-state `system`/`light`/`dark` theme switching + OS `matchMedia` tracking, all 10 Settings-only color themes (`data-theme` + `.dark` polarity + top-bar cycle preservation), hovering `SettingsMenu` 50% faded backdrop and `localStorage` persistence, pagination panel `Top`/`Bottom` positioning, `inspectorOnNavigate` (`keep_last`/`always_show`/`always_hide`) and lightbox preferences, and Reset to Defaults.
6. **`tests/keyboard-shortcuts.test.tsx`:** Verifies `isEditableTarget` and `computeGridMoveIndex` helpers, workspace navigation/focus/selection/pagination/zoom/filter shortcuts, `Escape` overlay stacking, editable-target and disable-shortcuts guards, and extended lightbox shortcuts (`Home`/`End`, `Shift+F`, `Shift+T`, `Shift+S`, `I`).
7. **`e2e/navigator-gallery.spec.ts` + `e2e/helpers/mock-s3.ts`:** Spawns an isolated Node S3 mock server, generates synthetic PNG & EXIF JPEG fixtures with `ffmpeg`, launches compiled `../rust-s3-navigator/target/debug/s3-navigator` + Vite dev server, and drives headless Chromium through bucket/folder navigation, List/Gallery view toggle, zoom slider buckets, page 1 <-> page 2 URL sync, lightbox filmstrip & EXIF camera inspection (`Sony` / `A7IV`), and upload -> rename/move -> tag edit -> delete flows.
