# `rust-s3-navigator-ui`

Web frontend for [`rust-s3-navigator`](../rust-s3-navigator) — an S3-compatible object storage navigator, classic Google Picasa-style media gallery, permission inspector, and YouTube-grade browser-native video player.

## Canonical Specifications

All architecture, API contracts, and UI specifications live in the sibling canonical repository:
- `../rust-s3-navigator/SPEC.md`
- `../rust-s3-navigator/specs/00-repository-and-toolchain.md`
- `../rust-s3-navigator/specs/06-ui-navigator-and-picasa-gallery.md`
- `../rust-s3-navigator/specs/07-ui-youtube-grade-video-player.md`

## LTS Toolchain Stack

- **Runtime / Package Manager:** Node 22 LTS + `pnpm`
- **Framework:** React 19 + Vite + TypeScript (strict)
- **Styling & Data:** Tailwind CSS v4 + TanStack Query v5 + `lucide-react`
- **Streaming & API Typing:** `hls.js` + `openapi-typescript` / `openapi-fetch`
- **Testing:** Vitest + Testing Library + Playwright

## OpenAPI Client Sync

Regenerate `src/api/schema.d.ts` from the backend OpenAPI 3.1 export (`../rust-s3-navigator/openapi/openapi.json`):

```bash
pnpm run gen:api
```
