# `specs/00-ui-toolchain-and-container.md` — UI Toolchain, OpenAPI Sync, Container & CI

> **Status:** Implemented.

## 1. Purpose & Owned Files

Defines the Node LTS toolchain, strict TypeScript/ESLint baseline, OpenAPI 3.1 client generation, Vite dev proxy, Nginx streaming container, Playwright harness config, and CI workflow for `rust-s3-navigator-ui`.

### Owned Files
- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`
- `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `playwright.config.ts`
- `.env.example`, `.gitignore`
- `Dockerfile`, `nginx.conf`
- `.github/workflows/ci.yml`
- `src/api/schema.d.ts`
- `tests/setup.ts`, `tests/api-contract.test.ts`

---

## 2. Toolchain & Dependencies (`package.json`)

- **Runtime & Package Manager:** Node `22 LTS` + `pnpm` (`10+`, `onlyBuiltDependencies: ["esbuild"]` in `pnpm-workspace.yaml`).
- **Runtime Dependencies:**
  - `react` & `react-dom` (`^19.1.0`)
  - `@tanstack/react-query` (`^5.75.0`)
  - `openapi-fetch` (`^0.13.5`)
  - `hls.js` (`^1.6.0`)
  - `lucide-react` (`^0.511.0`)
- **Dev & Test Dependencies:**
  - `vite` (`^6.2.0`), `@vitejs/plugin-react` (`^4.4.1`), `tailwindcss` & `@tailwindcss/vite` (`^4.1.0`)
  - `typescript` (`^5.8.3`), `openapi-typescript` (`^7.6.1`), `@types/node`, `@types/react`, `@types/react-dom`
  - `eslint` (`^10.0.0`), `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks` (`^7.0.0`)
  - `vitest` (`^3.1.2`), `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`
  - `@playwright/test` (`^1.65.1`)

### Strict Compiler & Lint Rules
- `tsconfig.json`: `"strict": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`, `"noFallthroughCasesInSwitch": true`, covering `src`, `tests`, `e2e`, `vite.config.ts`, and `playwright.config.ts`.
- `eslint.config.js`: extends `@eslint/js` recommended + `typescript-eslint` recommended + `eslint-plugin-react-hooks` recommended rules; ignores `dist`, `node_modules`, `src/api/schema.d.ts`, `playwright-report`, and `test-results`.

---

## 3. OpenAPI Synchronization & Vite Dev Server

1. **`pnpm run gen:api`:** Runs `openapi-typescript ../rust-s3-navigator/openapi/openapi.json -o src/api/schema.d.ts`.
2. **Vite Dev Proxy (`vite.config.ts`):**
   - Listens on port `5173`.
   - Proxies `/api`, `/healthz`, and `/readyz` (`changeOrigin: true`) to `process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8080'`.
   - Configures Vitest (`environment: 'jsdom'`, `globals: true`, `setupFiles: ['./tests/setup.ts']`, `include: ['tests/**/*.test.{ts,tsx}']`).
3. **`tests/setup.ts`:** Loads `@testing-library/jest-dom/vitest` and polyfills `window.matchMedia`, `IntersectionObserver` (triggering immediate visibility in jsdom), and `Element.prototype.scrollIntoView`.

---

## 4. Production Container (`Dockerfile` & `nginx.conf`)

1. **Stage 1 (`builder`):** `node:22-bookworm-slim`, enables `corepack` + `pnpm`, runs `pnpm install --frozen-lockfile`, builds static bundle via `pnpm run build` (`dist/`).
2. **Stage 2 (`runtime`):** `nginx:1.27-alpine`:
   - Copies `/app/dist` to `/usr/share/nginx/html`.
   - Mounts `nginx.conf` as `/etc/nginx/templates/default.conf.template` using `BACKEND_HOST` (default `backend`) and `BACKEND_PORT` (default `8080`), exposing port `80`.
   - **Streaming & Upload Directives (`nginx.conf`):**
     - `client_max_body_size 0;` (unbounded multipart / streaming uploads)
     - `proxy_http_version 1.1;`
     - `proxy_buffering off;` and `proxy_request_buffering off;`
     - `proxy_read_timeout 3600s;` and `proxy_send_timeout 3600s;`
     - `/healthz` and `/readyz` proxied directly; `/` serves SPA fallback (`try_files $uri $uri/ /index.html`).

---

## 5. Browser E2E Runner & CI Pipeline

- **`playwright.config.ts`:** Targets `./e2e`, `timeout: 60_000`, `expect.timeout: 15_000`, `workers: 1`, `retries: 0`, `trace: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, headless Chromium preferring `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` or `/usr/bin/chromium` with `--no-sandbox` and `--disable-dev-shm-usage`.
- **`.github/workflows/ci.yml`:**
  - `verify` job (`ubuntu-latest`, Node `22`, `pnpm 10`): `pnpm install --frozen-lockfile`, `typecheck`, `lint`, `test`, `build`.
  - `docker` job (`needs: verify`): multi-platform (`linux/amd64`, `linux/arm64`) Buildx push to `ghcr.io/${{ github.repository }}` with branch/SHA/`latest` tags; scheduled daily `03:00 UTC` rebuild with `no-cache: true`.

---

## 6. Test Coverage Mapping

- **`tests/api-contract.test.ts`:** Verifies all expected backend REST paths from `src/api/schema.d.ts` (health, system capabilities, profiles, permissions, navigation, object CRUD, media, video tracks/streams/subtitles/HLS) and verifies `parseApiError()` extracts structured backend `ErrorEnvelope` fields (`code`, `message`, `action`, `retryable`).
