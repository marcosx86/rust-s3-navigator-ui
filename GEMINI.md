# Repository Agent Directives (`rust-s3-navigator-ui`)

## 1. MANDATORY: Canonical Spec-Driven Development (`../rust-s3-navigator/SPEC.md` -> `specs/` -> Implementation)

**Hard Directive:** This sibling UI repository follows strict spec-driven development anchored to the canonical specifications in the backend repository:
- Foundational architecture & conventions: [`../rust-s3-navigator/SPEC.md`](../rust-s3-navigator/SPEC.md)
- Repo, toolchain & container proxy rules: [`../rust-s3-navigator/specs/00-repository-and-toolchain.md`](../rust-s3-navigator/specs/00-repository-and-toolchain.md)
- UI Navigator, Profiles, Permissions & Picasa Gallery: [`../rust-s3-navigator/specs/06-ui-navigator-and-picasa-gallery.md`](../rust-s3-navigator/specs/06-ui-navigator-and-picasa-gallery.md)
- YouTube-Grade Browser-Native Video Player: [`../rust-s3-navigator/specs/07-ui-youtube-grade-video-player.md`](../rust-s3-navigator/specs/07-ui-youtube-grade-video-player.md)

### Workflow Rules
1. **Source of Truth:** Treat `../rust-s3-navigator/SPEC.md`, `../rust-s3-navigator/specs/*.md`, and the exported OpenAPI schema (`../rust-s3-navigator/openapi/openapi.json`) as the canonical specification.
2. **Discuss & Confirm Before Editing:** Any proposed change to behavior, UI architecture, API usage, or contracts **MUST** first be discussed and explicitly confirmed by the user in Phase A before editing canonical specs or implementing changes.
3. **Propagate in Strict Order:** Update canonical specs (`../rust-s3-navigator/SPEC.md` + `specs/*.md`) + OpenAPI schema first, regenerate typed clients (`pnpm run gen:api`), and then implement UI components and tests.

---

## 2. MANDATORY: Use-Case Driven Test Coverage

Every UI feature and change MUST include automated tests aligned with `specs/06` and `specs/07`:
- Typed OpenAPI schema sync, connection forms (override badges & secret-preservation payloads), and permission-engine UI gating.
- Classic Google Picasa numbered pagination, URL state synchronization, zoom slider thumbnail bucket switching, and gallery lightbox + filmstrip navigation.
- YouTube-grade `<video>` player behaviors (Direct vs MSE `hls.js` transport, buffering/storyboard hover, Stats for Nerds, speed presets/precision/hold-Spacebar/frame-stepping, single/playlist/A-B segment loop, audio/subtitle/quality selection).
- Run `pnpm run typecheck`, `pnpm run lint`, `pnpm test`, `pnpm run build` (and `pnpm run test:e2e` for E2E flows) before committing.

---

## 3. MANDATORY: Git Commit at End of Every Prompt Execution

Whenever files are created, modified, or deleted in this repository, stage and commit them using Conventional Commits (`feat(ui): ...`, `feat(player): ...`, `fix(ui): ...`, `test(ui): ...`, `chore(ui): ...`).
- Never commit `.env`, `.env.local`, credentials, `node_modules/`, `dist/`, `.vite/`, `coverage/`, or Playwright reports/results.
- Leave `git status --short` completely clean in both `rust-s3-navigator-ui` and `../rust-s3-navigator` before concluding.

---

## 4. Two-Phase Turn Protocol

1. **Phase A (Read-Only Proposal):** Do not modify repository files when proposing unconfirmed changes.
2. **Phase B (Confirmed Execution):** Apply spec/OpenAPI updates -> generate API client -> implement UI + tests -> run verification suite -> commit cleanly.
