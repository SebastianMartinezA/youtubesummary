# YouTube Summary Extension Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-ready MV3 Chrome extension that adds a hover-only `Summarize Video` control to YouTube watch pages, extracts transcripts, opens the configured AI provider, and injects a summary prompt with graceful recovery.

**Architecture:** Use a background service worker, a YouTube content script with a Shadow DOM overlay, provider-domain content scripts with adapter-based heuristics, and shared modules for prompt generation, transcript normalization, storage, and message contracts. Keep the codebase small, framework-free, and test-first.

**Tech Stack:** TypeScript, Vite, Chrome Extension Manifest V3, Vitest, Playwright

---

## Chunk 1: Project Foundation

### Task 1: Scaffold toolchain and manifest

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.node.json`
- Create: `vite.config.ts`
- Create: `manifest.json`
- Create: `.eslintrc.cjs`
- Create: `.prettierrc.json`
- Create: `.gitignore`

- [ ] Step 1: Write failing config-aware smoke tests for manifest/build assumptions.
- [ ] Step 2: Run targeted test command and observe failure.
- [ ] Step 3: Add minimal package/build/config files.
- [ ] Step 4: Run the targeted tests again until green.

### Task 2: Create shared type and storage contracts

**Files:**
- Create: `src/shared/types.ts`
- Create: `src/shared/messages.ts`
- Create: `src/shared/constants.ts`
- Create: `src/shared/storage.ts`
- Test: `tests/shared/storage.test.ts`

- [ ] Step 1: Write failing storage/settings tests.
- [ ] Step 2: Run `npm run test -- tests/shared/storage.test.ts`.
- [ ] Step 3: Implement shared contracts and storage wrapper.
- [ ] Step 4: Re-run targeted tests.

## Chunk 2: Transcript and Prompt Core

### Task 3: Build transcript extraction primitives

**Files:**
- Create: `src/transcript/types.ts`
- Create: `src/transcript/normalize.ts`
- Create: `src/transcript/caption-track.ts`
- Create: `src/transcript/dom-fallback.ts`
- Create: `src/transcript/extractor.ts`
- Test: `tests/transcript/extractor.test.ts`

- [ ] Step 1: Write failing tests for caption-track success, DOM fallback success, unusual formatting, and missing transcript cases.
- [ ] Step 2: Run `npm run test -- tests/transcript/extractor.test.ts`.
- [ ] Step 3: Implement normalization and extractor strategies.
- [ ] Step 4: Re-run targeted tests.

### Task 4: Build prompt generator

**Files:**
- Create: `src/prompt/builder.ts`
- Test: `tests/prompt/builder.test.ts`

- [ ] Step 1: Write failing tests for concise/detailed/bullets output, metadata toggle, transcript fallback, and language preference.
- [ ] Step 2: Run `npm run test -- tests/prompt/builder.test.ts`.
- [ ] Step 3: Implement prompt builder.
- [ ] Step 4: Re-run targeted tests.

## Chunk 3: Provider Adapters

### Task 5: Implement provider adapter contract and heuristics

**Files:**
- Create: `src/providers/types.ts`
- Create: `src/providers/utils.ts`
- Create: `src/providers/chatgpt.ts`
- Create: `src/providers/gemini.ts`
- Create: `src/providers/claude.ts`
- Create: `src/providers/index.ts`
- Test: `tests/providers/adapters.test.ts`

- [ ] Step 1: Write failing DOM-heuristic tests for ready detection, input detection, submit fallback, and copy-only failure.
- [ ] Step 2: Run `npm run test -- tests/providers/adapters.test.ts`.
- [ ] Step 3: Implement adapters and shared retry helpers.
- [ ] Step 4: Re-run targeted tests.

## Chunk 4: Extension Runtime

### Task 6: Implement background workflow

**Files:**
- Create: `src/background/index.ts`
- Test: `tests/background/worker.test.ts`

- [ ] Step 1: Write failing tests for tab routing, recovery-state persistence, and settings lookup.
- [ ] Step 2: Run `npm run test -- tests/background/worker.test.ts`.
- [ ] Step 3: Implement service worker message handling.
- [ ] Step 4: Re-run targeted tests.

### Task 7: Implement YouTube UI/controller

**Files:**
- Create: `src/content/youtube-controller.ts`
- Create: `src/content/youtube-content.ts`
- Create: `src/content/ui/shadow-root.ts`
- Create: `src/content/ui/button.ts`
- Create: `src/content/ui/toast.ts`
- Create: `src/content/ui/styles.ts`
- Test: `tests/content/youtube-controller.test.ts`

- [ ] Step 1: Write failing tests for hover-only button mount, idempotent rerender handling, disabled state without transcript, and SPA navigation.
- [ ] Step 2: Run `npm run test -- tests/content/youtube-controller.test.ts`.
- [ ] Step 3: Implement controller and UI modules.
- [ ] Step 4: Re-run targeted tests.

### Task 8: Implement provider content entry

**Files:**
- Create: `src/content/provider-content.ts`
- Test: `tests/content/provider-content.test.ts`

- [ ] Step 1: Write failing tests for prompt injection, auto-submit on/off, delayed readiness, and recovery fallback.
- [ ] Step 2: Run `npm run test -- tests/content/provider-content.test.ts`.
- [ ] Step 3: Implement provider-domain content entry.
- [ ] Step 4: Re-run targeted tests.

### Task 9: Build options page

**Files:**
- Create: `src/options/index.html`
- Create: `src/options/main.ts`
- Create: `src/options/styles.css`
- Test: `tests/options/options.test.ts`

- [ ] Step 1: Write failing tests for settings load/save and transcript fallback toggle.
- [ ] Step 2: Run `npm run test -- tests/options/options.test.ts`.
- [ ] Step 3: Implement options page.
- [ ] Step 4: Re-run targeted tests.

## Chunk 5: End-to-End and Delivery

### Task 10: Add E2E fixtures and Playwright coverage

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/fixtures/*`
- Create: `tests/e2e/extension.spec.ts`

- [ ] Step 1: Write the E2E tests for extension load, button presence, no duplicates, SPA navigation, provider mocks, and recovery state.
- [ ] Step 2: Run the E2E suite to observe failures.
- [ ] Step 3: Implement or adjust runtime glue until the suite passes.
- [ ] Step 4: Re-run the E2E suite with traces/screenshots/video on failure.

### Task 11: Documentation and packaging

**Files:**
- Create: `README.md`
- Create: `scripts/package.mjs`

- [ ] Step 1: Write README/package expectations as failing checklist items.
- [ ] Step 2: Implement documentation and packaging script.
- [ ] Step 3: Run `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test`, and `npm run package`.
- [ ] Step 4: Confirm outputs and summarize known limitations.
