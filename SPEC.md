# `rust-s3-navigator-ui` — Web Frontend Architecture & Specification

> **Status:** Active specification for `/home/marcos/git/rust-s3-navigator-ui`.
> Companion backend specification and OpenAPI 3.1 contract live in [`../rust-s3-navigator/SPEC.md`](../rust-s3-navigator/SPEC.md) and [`../rust-s3-navigator/openapi/openapi.json`](../rust-s3-navigator/openapi/openapi.json).

## 1. Overview & Architecture

`rust-s3-navigator-ui` is the Web UI companion to [`rust-s3-navigator`](../rust-s3-navigator). Built on Node 22 LTS + `pnpm` + Vite 6 + React 19 + TypeScript (strict) + Tailwind CSS v4 + TanStack Query v5, it consumes the backend's exported OpenAPI 3.1 contract with zero hand-written DTO types.

### Runtime Data Flow

```text
+-----------------------------------------------------------------------------+
| Browser (React 19 + TanStack Query v5 + openapi-fetch + Native <video>)     |
|  - URL Search Params <-> Picasa Pagination / Prefix / Lightbox Sync         |
|  - Permission-Gated Controls + 403 S3_ACCESS_DENIED Auto-Invalidation       |
+--------------------------------------+--------------------------------------+
                                       | HTTP/1.1 or HTTP/2 (JSON, Multipart, Range)
                                       v
+-----------------------------------------------------------------------------+
| Dev: Vite Proxy (vite.config.ts)  |  Prod: Nginx Container (nginx.conf)     |
|  - Proxies /api/*, /healthz,      |  - Serves static SPA (/usr/share/nginx) |
|    /readyz -> VITE_API_BASE_URL   |  - Proxies /api/* -> BACKEND_HOST:PORT  |
|                                   |  - proxy_buffering off, max_body 0      |
+--------------------------------------+--------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
| rust-s3-navigator Backend API (../rust-s3-navigator)                        |
|  - OpenAPI 3.1 Schema Source: ../rust-s3-navigator/openapi/openapi.json     |
+-----------------------------------------------------------------------------+
```

---

## 2. Spec-to-Code Map

| Spec Document | Status | Owned Files |
| :--- | :--- | :--- |
| [`SPEC.md`](SPEC.md) | Active | UI architecture, runtime data flow, non-negotiables, toolchain & CI conventions |
| [`specs/00-ui-toolchain-and-container.md`](specs/00-ui-toolchain-and-container.md) | **Implemented** | `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`, `Dockerfile`, `nginx.conf`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`, `src/api/schema.d.ts`, `tests/setup.ts`, `tests/api-contract.test.ts` |
| [`specs/01-navigator-and-picasa-gallery.md`](specs/01-navigator-and-picasa-gallery.md) | **Implemented** | `index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`, `src/api/{client,errors}.ts`, `src/hooks/{useBrowserUrlState,useKeyboardShortcuts}.ts`, `src/components/*`, `src/features/{profiles,permissions,browser,gallery,uploads}/*`, `tests/*.test.tsx`, `e2e/*` |
| [`specs/02-youtube-grade-video-player.md`](specs/02-youtube-grade-video-player.md) | **Planned** | `src/features/player/*`, `tests/player/*`, `e2e/player.spec.ts` (consumes implemented backend endpoints in [`../rust-s3-navigator/specs/05-video-streaming-and-tracks.md`](../rust-s3-navigator/specs/05-video-streaming-and-tracks.md)) |

---

## 3. UI Architectural Non-Negotiables

1. **OpenAPI-Generated Contracts Only:** Regenerate `src/api/schema.d.ts` via `pnpm run gen:api` from `../rust-s3-navigator/openapi/openapi.json`; never maintain parallel hand-written backend request/response interfaces.
2. **Query-Parameter S3 Object Keys:** Object keys MUST pass through query parameters (`?key=...`) or JSON bodies, never URL path segments, preserving keys containing `//`, spaces, `#`, `%`, or Unicode.
3. **URL State Synchronization:** Active `profile`, `bucket`, `prefix`, `page`, `per_page`, `sort`, `order`, `search`, `media_type`, `view`, and lightbox `item` stay synchronized bidirectionally with URL search parameters.
4. **Permission-Engine Driven UI:** Controls enforce `CapabilityGate` decisions (`allowed`, `unknown`, `denied` with exact `reason` + `source` tooltip); any `403 S3_ACCESS_DENIED` response triggers global query invalidation and user notification.
5. **Write-Only Secret Discipline:** Never expect plaintext secrets from backend APIs; preserve stored profile secrets on update by omitting blank `secret_access_key` / `session_token` fields and passing `reuse_secret_from_profile_id` during ad-hoc connection tests.
6. **Zero Proxy Buffering for Media & Uploads:** Nginx (`nginx.conf`) MUST keep `proxy_buffering off`, `proxy_request_buffering off`, and `client_max_body_size 0` so Range streaming and large multipart uploads stream without disk bottlenecks.
7. **Browser-Native `<video>` First:** Video playback MUST mount a real DOM `<video>` element (supporting Direct Range and `hls.js` MSE plus PiP, Media Session, Fullscreen, `<track>`, `getVideoPlaybackQuality`, `requestVideoFrameCallback`, and `preservesPitch`) so native APIs and browser extensions work unmodified.

---

## 4. Toolchain, CI & Verification Conventions

- **Runtime:** Node `22 LTS`, `pnpm` `10+`, React `19`, Vite `6`, TypeScript `5.8` (strict), Tailwind CSS `v4`, TanStack Query `v5`, `hls.js`, Vitest `3`, Playwright `1.65`.
- **Verification commands (run before every commit):**
  - `pnpm run gen:api` (syncs `src/api/schema.d.ts` when backend OpenAPI changes)
  - `pnpm run typecheck` (`tsc --noEmit`)
  - `pnpm run lint` (`eslint .`)
  - `pnpm test` (`vitest run`)
  - `pnpm run build` (`tsc --noEmit && vite build`)
  - `pnpm run test:e2e` (`playwright test` — requires compiled `../rust-s3-navigator/target/debug/s3-navigator`, `ffmpeg`, and Chromium)
- **CI & Container Build (`.github/workflows/ci.yml`):**
  - Runs `verify` (`typecheck`, `lint`, `test`, `build`) on pushes/PRs to `main` and daily at `03:00 UTC`.
  - Builds and pushes multi-arch (`linux/amd64`, `linux/arm64`) Nginx runtime images to `ghcr.io` on non-PR events (`no-cache` on scheduled daily rebuilds).
  - Local container build: `docker build -t rust-s3-navigator-ui:local .`
