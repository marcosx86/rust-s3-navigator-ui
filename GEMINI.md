# Repository Agent Directives (`rust-s3-navigator-ui`)

## 1. MANDATORY: Spec-Driven Development (`SPEC.md` -> `specs/` -> Implementation)

**Hard Directive:** This UI repository owns its own frontend specifications under [`SPEC.md`](SPEC.md) and [`specs/`](specs/00-ui-toolchain-and-container.md), anchored to the backend API contract (`../rust-s3-navigator/openapi/openapi.json`) in the sibling [`../rust-s3-navigator`](../rust-s3-navigator) repository.

### Canonical Specification Map
- Foundational UI architecture & non-negotiables: [`SPEC.md`](SPEC.md)
- Toolchain, OpenAPI sync, Nginx container & CI: [`specs/00-ui-toolchain-and-container.md`](specs/00-ui-toolchain-and-container.md)
- Navigator, profiles, permission gating & Picasa gallery: [`specs/01-navigator-and-picasa-gallery.md`](specs/01-navigator-and-picasa-gallery.md)
- YouTube-grade browser-native video player: [`specs/02-youtube-grade-video-player.md`](specs/02-youtube-grade-video-player.md)
- Backend OpenAPI schema & backend specs: [`../rust-s3-navigator/openapi/openapi.json`](../rust-s3-navigator/openapi/openapi.json) & [`../rust-s3-navigator/SPEC.md`](../rust-s3-navigator/SPEC.md)

### Workflow Rules
1. **Source of Truth:** Treat `SPEC.md`, `specs/*.md`, and the backend's exported `../rust-s3-navigator/openapi/openapi.json` as the canonical specification for UI behavior and API types.
2. **Discuss & Confirm Before Editing:** Any proposed change to UI behavior, architecture, or API usage **MUST** first be discussed and explicitly confirmed by the user in Phase A before editing `SPEC.md`, `specs/*.md`, or code.
3. **Propagate in Strict Order:** When confirmed, update `SPEC.md` + affected `specs/*.md` first (or wait for backend spec/OpenAPI updates if API contracts change), run `pnpm run gen:api`, and then implement components and tests.

---

## 2. MANDATORY: Use-Case Driven Test Coverage

Every UI feature and modification MUST include automated tests aligned with `SPEC.md` and `specs/00`–`02`:
- OpenAPI typed contract binding, profile persistence forms (override badges & blank secret omission), and permission-engine UI gating.
- Google Picasa numbered pagination, URL state sync, zoom slider thumbnail bucket switching, and gallery lightbox + filmstrip inspection.
- YouTube-grade `<video>` player behaviors (`specs/02`: Direct vs MSE `hls.js` transport, storyboard hover, Stats for Nerds, speed presets/precision/hold-Spacebar/frame-stepping, single/playlist/A-B loop, stream/subtitle controls).
- Run `pnpm run typecheck`, `pnpm run lint`, `pnpm test`, `pnpm run build` (and `pnpm run test:e2e` for E2E flows) before committing.

---

## 3. MANDATORY: Git Commit at End of Every Prompt Execution

Whenever files are created, modified, or deleted in this repository (or in `../rust-s3-navigator`), stage and commit them using Conventional Commits (`feat(ui): ...`, `feat(player): ...`, `fix(ui): ...`, `docs(specs): ...`, `test(ui): ...`, `chore(ui): ...`).
- Never commit `.env`, `.env.local`, credentials, `node_modules/`, `dist/`, `.vite/`, `coverage/`, or Playwright reports/results.
- Leave `git status --short` completely clean in both `rust-s3-navigator-ui` and `../rust-s3-navigator` before concluding.

---

## 4. Two-Phase Turn Protocol

1. **Phase A (Read-Only Proposal):** Do not modify repository files when proposing unconfirmed changes.
2. **Phase B (Confirmed Execution):** Update `SPEC.md` + affected `specs/*.md` -> run `pnpm run gen:api` if OpenAPI changed -> implement UI + tests -> run verification suite -> commit cleanly.
