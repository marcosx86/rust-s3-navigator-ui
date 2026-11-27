# `rust-s3-navigator-ui`

Web frontend for [`rust-s3-navigator`](../rust-s3-navigator) — a fast, single-tenant S3-compatible object storage navigator, permission inspector, classic Google Picasa-style media gallery, lightbox viewer, and upload manager.

Built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **TanStack Query v5**, and strictly typed API bindings generated directly from the backend OpenAPI 3.1 schema.

---

## Overview & Current Scope

| Feature Area | Spec | Status |
| :--- | :--- | :--- |
| **OpenAPI-typed API layer, Nginx proxy & CI** | [`specs/00`](specs/00-ui-toolchain-and-container.md) | **Implemented & tested** |
| **Connection Profile Switcher & Persistent Form** (provider presets, `CLI`/`ENV`/`.env` override badges, TLS/checksum options, secret-preserving updates, ad-hoc connection test) | [`specs/01`](specs/01-navigator-and-picasa-gallery.md) | **Implemented & tested** |
| **Permission Engine Inspector & Inline Gating** (Capabilities/Policy/ACL tabs, opt-in write probe, automatic `403 S3_ACCESS_DENIED` invalidation, disabled controls with reason tooltips) | [`specs/01`](specs/01-navigator-and-picasa-gallery.md) | **Implemented & tested** |
| **Google Picasa Gallery & Browser** (numbered pagination + ellipses + URL state sync, continuous `120–360px` zoom slider mapped to `sm`/`md`/`lg` thumbnails, 2x2 folder collages, List/Gallery view toggle) | [`specs/01`](specs/01-navigator-and-picasa-gallery.md) | **Implemented & tested** |
| **Media Lightbox & Object Operations** (zoom/pan, bottom filmstrip, EXIF + S3 metadata inspector, direct `<= 16 MiB` & concurrent `8 MiB` multipart upload queue, batch actions, copy/move, recursive folder delete guard, tags, presign) | [`specs/01`](specs/01-navigator-and-picasa-gallery.md) | **Implemented & tested** |
| **YouTube-Grade Browser-Native Video Player** (buffer bar, Stats for Nerds, precision speed / hold-`Spacebar` 2x, A-B/playlist loop, `hls.js` MSE & track/subtitle selectors) | [`specs/02`](specs/02-youtube-grade-video-player.md) | **Planned next** *(backend endpoints ready in [`../rust-s3-navigator/specs/05`](../rust-s3-navigator/specs/05-video-streaming-and-tracks.md))* |

---

## Prerequisites

- **Node.js `22 LTS`** and **`pnpm`** (`corepack enable` supported)
- **Sibling backend checkout:** `../rust-s3-navigator` placed in the same parent folder for OpenAPI type generation (`../rust-s3-navigator/openapi/openapi.json`) and local API proxying
- **For E2E browser tests (`pnpm run test:e2e`) only:**
  - Compiled backend debug binary at `../rust-s3-navigator/target/debug/s3-navigator` (`cargo build` inside `../rust-s3-navigator`)
  - `ffmpeg` available on `PATH`
  - System `/usr/bin/chromium` (or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`, or install Playwright Chromium)

---

## Quick Start

### Option A: Local Vite Dev Server (Fastest UI Workflow)

1. Start the Rust backend in [`../rust-s3-navigator`](../rust-s3-navigator) (default `http://127.0.0.1:8080`).
2. Configure env, install dependencies, sync OpenAPI types, and start Vite:

   ```bash
   cp .env.example .env   # Sets VITE_API_BASE_URL=http://127.0.0.1:8080
   pnpm install
   pnpm run gen:api
   pnpm run dev
   ```

3. Open [http://localhost:5173](http://localhost:5173). Vite automatically proxies `/api`, `/healthz`, and `/readyz` requests to `VITE_API_BASE_URL` (see [vite.config.ts](vite.config.ts)).

### Option B: Docker / Nginx Streaming Stack

- **Full stack with Compose:** Run `docker compose --profile dev up --build` from `../rust-s3-navigator` (serves the Nginx UI on `http://localhost:3000` with a pre-seeded MinIO instance).
- **Standalone UI container:** Build [Dockerfile](Dockerfile) (`node:22-bookworm-slim` -> `nginx:1.27-alpine`). [nginx.conf](nginx.conf) templates `BACKEND_HOST` (default `backend`) and `BACKEND_PORT` (default `8080`), sets `client_max_body_size 0` for large uploads, and sets `proxy_buffering off` / `proxy_request_buffering off` so HTTP `206` range streams and multipart uploads never buffer to proxy disk:

  ```bash
  docker build -t rust-s3-navigator-ui:local .
  docker run --rm -p 3000:80 -e BACKEND_HOST=host.docker.internal -e BACKEND_PORT=8080 rust-s3-navigator-ui:local
  ```

---

## Architecture Highlights for Newcomers

- **Zero Hand-Drifted DTOs ([`src/api/`](src/api/client.ts)):** [schema.d.ts](src/api/schema.d.ts) is generated from `../rust-s3-navigator/openapi/openapi.json`. `apiClient` wraps `openapi-fetch`, parses structured backend [`ErrorEnvelope`](src/api/errors.ts) payloads, and runs a response middleware that intercepts any `403 S3_ACCESS_DENIED` to immediately invalidate cached capability badges and permission drawers.
- **Shareable URL Workspace State ([`useBrowserUrlState.ts`](src/hooks/useBrowserUrlState.ts)):** `profile`, `bucket`, `prefix`, `page`, `per_page` (`24`/`48`/`96`/`192`, default `48`), `sort`, `order`, `search`, `media_type`, `view`, and open lightbox `item` sync smoothly with URL query parameters.
- **Classic Google Picasa Zoom & Thumbnail Buckets ([`zoom.ts`](src/features/gallery/zoom.ts), [`MediaCard.tsx`](src/features/gallery/MediaCard.tsx)):** Moving the footer slider (`120px`–`360px`) resizes grid cards fluidly while mapping image requests onto only three backend cache buckets (`sm <= 190px`, `md 191–310px`, `lg > 310px`), preventing redundant thumbnail re-fetches during continuous drags.
- **Permission-Engine Driven UI ([`features/permissions/`](src/features/permissions/PermissionsDrawer.tsx)):** Every mutating/read control receives a `CapabilityGate` built from backend permission reports, disabling restricted operations inline with the exact IAM/policy/ACL reason tooltip.
- **Direct & Multipart Upload Queue ([`useUploadManager.ts`](src/features/uploads/useUploadManager.ts)):** Files `<= 16 MiB` upload via single `PUT` XHR with progress & cancel support; larger files split into `8 MiB` parts with 3 concurrent part workers and clean server-side abort on cancel.
- **No-Flash Theme Toggle ([`index.html`](index.html), [`ThemeProvider.tsx`](src/components/ThemeProvider.tsx)):** Applies light/dark class on `<html>` before first paint using `localStorage['s3nav-theme']`.

---

## Project Directory Layout

```text
rust-s3-navigator-ui/
├── SPEC.md                           # UI architecture, Spec-to-Code map, non-negotiables & CI conventions
├── GEMINI.md                         # UI spec-driven workflow, testing & commit rules
├── specs/                            # UI specifications (00-toolchain, 01-gallery, 02-video-player)
├── index.html                        # Pre-paint light/dark script + app mount point
├── package.json / pnpm-lock.yaml     # Node 22 + pnpm scripts & dependencies
├── vite.config.ts                    # Vite dev proxy (/api, /healthz, /readyz) + Vitest jsdom config
├── playwright.config.ts              # Chromium Playwright config (single-worker, headless)
├── Dockerfile / nginx.conf           # Multi-stage Vite build -> nginx:1.27-alpine streaming reverse proxy
├── .github/workflows/ci.yml          # Typecheck/lint/test/build + multi-arch GHCR Docker publish
├── src/
│   ├── main.tsx / index.css / App.tsx# React Query provider, Tailwind v4 theme setup, workspace shell
│   ├── api/                          # OpenAPI schema types, openapi-fetch client, URL builders, ErrorEnvelope
│   ├── hooks/                        # useBrowserUrlState (URL <-> UI workspace state sync)
│   ├── components/                   # Modal, ThemeProvider, ToastProvider, byte/date formatters
│   └── features/
│       ├── profiles/                 # ProfileSwitcher, ProfileForm (presets & overrides), ProfileDrawer
│       ├── permissions/              # PermissionBadge, PermissionsDrawer (Capabilities/Policy/ACL), gates
│       ├── browser/                  # Sidebar, WorkspaceHeader, ActionBar, DetailListView, ObjectModals
│       ├── gallery/                  # PicasaGalleryGrid, MediaCard, FolderCollageCard, ZoomSlider, PaginationBar, LightboxModal
│       └── uploads/                  # useUploadManager (single PUT & multipart), UploadQueuePanel
├── tests/                            # Vitest + Testing Library unit/component specs
│   ├── setup.ts                      # jest-dom setup + matchMedia/IntersectionObserver/scrollIntoView polyfills
│   ├── api-contract.test.ts          # Verifies OpenAPI endpoints & error parser contract
│   ├── permissions-gating.test.tsx   # Verifies inline gating tooltips & passive 403 invalidation
│   ├── picasa-pagination.test.tsx    # Verifies numbered buttons, ellipses, per-page & URL parsing
│   ├── profile-form.test.tsx         # Verifies CLI/ENV/.env badges, secret omission & ad-hoc secret reuse
│   └── zoom-slider.test.tsx          # Verifies sm/md/lg thumbnail bucket stability across slider drags
└── e2e/                              # End-to-end Playwright suite (Chromium + real Rust backend + mock S3)
    ├── helpers/mock-s3.ts            # Lightweight Node S3 server + ffmpeg PNG & EXIF JPEG fixture generators
    └── navigator-gallery.spec.ts     # Bucket/folder nav, pagination, zoom slider, EXIF lightbox, upload->move->tag->delete
```

---

## Available Scripts

All commands run from `/home/marcos/git/rust-s3-navigator-ui`:

| Command | Purpose |
| :--- | :--- |
| `pnpm run dev` | Start Vite development server on port `5173` with backend proxy |
| `pnpm run build` | Type-check (`tsc --noEmit`) and create production static bundle in `dist/` |
| `pnpm run preview` | Preview the built `dist/` bundle locally |
| `pnpm run gen:api` | Regenerate `src/api/schema.d.ts` from `../rust-s3-navigator/openapi/openapi.json` |
| `pnpm run typecheck` | Run strict TypeScript checking (`tsc --noEmit`) across `src`, `tests`, `e2e` |
| `pnpm run lint` | Run ESLint (TS + React Hooks v7 rules) across the repository |
| `pnpm test` | Run Vitest unit & component tests once (`vitest run`) |
| `pnpm run test:watch` | Run Vitest in interactive watch mode |
| `pnpm run test:e2e` | Run Playwright end-to-end browser tests in headless Chromium |

---

## Keeping Types in Sync with the Backend

This repository never hand-edits API DTO interfaces. Whenever the backend OpenAPI spec changes:

```bash
# 1. Re-export schema in sibling backend repo
cd ../rust-s3-navigator
cargo run -- --export-openapi openapi/openapi.json

# 2. Regenerate TypeScript schema & verify compilation in UI repo
cd ../rust-s3-navigator-ui
pnpm run gen:api
pnpm run typecheck
```

---

## Testing Guide

### 1. Fast Unit & Component Suite (Vitest)

Runs in jsdom without requiring a running backend or S3 server:

```bash
pnpm run typecheck
pnpm run lint
pnpm test
```

### 2. Full End-to-End Browser Suite (Playwright)

[navigator-gallery.spec.ts](e2e/navigator-gallery.spec.ts) boots an in-process Node mock S3 server, generates test PNG/EXIF JPEG media using `ffmpeg`, spawns the real compiled Rust backend (`../rust-s3-navigator/target/debug/s3-navigator`) and Vite dev server, and drives headless Chromium through navigation, pagination, zoom thresholds, EXIF lightbox inspection, upload, move/rename, tagging, and delete.

Ensure the backend binary is built at least once first:

```bash
cargo build --manifest-path ../rust-s3-navigator/Cargo.toml
pnpm run test:e2e
```

If Chromium lives in a non-default location, set:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chromium pnpm run test:e2e
```

---

## Troubleshooting

- **API calls fail or return `404`/`ECONNREFUSED` in `pnpm run dev`:** Ensure the Rust backend is running on the host/port matching `VITE_API_BASE_URL` in `.env` (default `http://127.0.0.1:8080`).
- **CORS errors in browser console:** Check that the backend's `cors_allowed_origins` in `config.toml` includes your dev origin (`http://localhost:5173` or `http://127.0.0.1:5173`).
- **Type errors right after pulling backend updates:** Run `pnpm run gen:api` to refresh `src/api/schema.d.ts` from `../rust-s3-navigator/openapi/openapi.json`.
- **Playwright fails immediately during `beforeAll`:** Verify `../rust-s3-navigator/target/debug/s3-navigator` exists (`cargo build`), `ffmpeg` is on `PATH`, and Chromium is present at `/usr/bin/chromium` (or `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`).

---

## Specifications & Contribution Workflow

- UI Architecture: [SPEC.md](SPEC.md)
- UI Toolchain & Container: [`specs/00-ui-toolchain-and-container.md`](specs/00-ui-toolchain-and-container.md)
- UI Navigator & Picasa Gallery: [`specs/01-navigator-and-picasa-gallery.md`](specs/01-navigator-and-picasa-gallery.md)
- YouTube-Grade Video Player (Planned): [`specs/02-youtube-grade-video-player.md`](specs/02-youtube-grade-video-player.md)
- Backend API & Architecture: [`../rust-s3-navigator/SPEC.md`](../rust-s3-navigator/SPEC.md)
- Contribution & testing rules: [GEMINI.md](GEMINI.md)
