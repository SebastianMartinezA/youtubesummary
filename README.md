# YouTube Summary Extension

Chrome Extension Manifest V3 that adds a hover-only `Summarize Video` control to YouTube watch pages, extracts the transcript when available, and sends a structured summary prompt to ChatGPT, Gemini, or Claude.

## Architecture

### Runtime

- `src/content/youtube-content.ts`: bootstraps the YouTube watch-page controller, handles SPA rerenders, and forwards summarize actions to the background worker.
- `src/content/youtube-controller.ts`: mounts the player overlay inside a `ShadowRoot`, keeps the button idempotent, checks transcript availability, and prepares the summarize payload.
- `src/background/index.ts`: stores recovery state, resolves provider targets, reuses tabs when configured, and retries prompt delivery until the provider content script is ready.
- `src/content/provider-content.ts`: receives provider injection messages, applies adapter heuristics, submits when configured, and falls back to recovery storage/clipboard if injection fails.
- `src/providers/*`: adapter contract and provider-specific heuristics for composer and submit detection.
- `src/transcript/*`: transcript extraction using caption tracks first and DOM fallback second.
- `src/prompt/builder.ts`: deterministic prompt generation based on transcript, metadata, style, and language settings.
- `src/options/*`: extension options page for provider, auto-submit, transcript fallback, and prompt preferences.

### Why this stays isolated

- UI is mounted in an open `ShadowRoot`.
- No global CSS or CSS reset is injected into YouTube or provider pages.
- No browser APIs are monkey-patched.
- Mutation observation is debounced and limited to the YouTube content layer.

## Permissions

- `storage`: persists options and prompt recovery state.
- `tabs`: opens provider tabs, reuses existing provider tabs, and routes prompt payloads to the correct tab.
- `https://www.youtube.com/*`: injects the YouTube watch-page content script and fetches transcript information in-page.
- `https://chatgpt.com/*`: injects the ChatGPT provider content script.
- `https://gemini.google.com/*`: injects the Gemini provider content script.
- `https://claude.ai/*`: injects the Claude provider content script.

No remote code, telemetry, analytics, or external backend is used.

## Transcript Extraction

The extension uses a layered strategy:

1. Read YouTube caption-track metadata exposed on the watch page.
2. Fetch and parse the caption XML when a track URL is available.
3. Normalize the transcript into clean plain text while preserving ordered segments internally.
4. Fall back to the visible transcript DOM when caption tracks are not available.
5. If nothing is available, disable the button by default and surface a clear reason to the user.

## Provider Adapters

Each adapter defines:

- target URL
- page readiness heuristics
- composer detection
- submit button detection
- prompt write behavior

Current adapters:

- ChatGPT
- Gemini
- Claude

If adapter injection fails, the prompt is kept in recovery storage so the request can be recovered instead of silently disappearing.

## Project Structure

```text
.
├── docs/
├── manifest.json
├── playwright.config.ts
├── scripts/
├── src/
│   ├── background/
│   ├── content/
│   ├── options/
│   ├── prompt/
│   ├── providers/
│   ├── shared/
│   └── transcript/
└── tests/
    ├── background/
    ├── content/
    ├── e2e/
    ├── options/
    ├── prompt/
    ├── providers/
    ├── shared/
    └── transcript/
```

## Development

Install dependencies:

```bash
npm install
```

Build once:

```bash
npm run build
```

Watch mode:

```bash
npm run dev
```

Lint:

```bash
npm run lint
```

Type-check:

```bash
npm run typecheck
```

Unit and integration tests:

```bash
npm run test
```

End-to-end tests:

```bash
npm run test:e2e
```

Package the built extension:

```bash
npm run package
```

## Load As Unpacked Extension

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable `Developer mode`.
4. Choose `Load unpacked`.
5. Select the repo `dist/` directory.

## Playwright End-to-End Coverage

The E2E suite loads the unpacked extension into a persistent Chromium context and routes real-origin requests to local fixtures for:

- YouTube watch pages with caption tracks
- YouTube watch pages without a transcript
- YouTube SPA-like navigation
- ChatGPT, Gemini, and Claude mock pages
- provider failure and recovery flows

Artifacts are retained on failure:

- trace
- screenshot
- video

## Known Limitations

- The production providers are moving UIs, so adapter heuristics may need refreshes over time.
- Transcript extraction currently focuses on standard watch pages, not live/DVR edge cases.
- Clipboard fallback depends on browser permissions and page capabilities at runtime.
- The options page does not yet provide an inline “test provider connection” tool.

## Add A New Provider

1. Add a new provider id in `src/shared/types.ts`.
2. Extend the adapter definitions in `src/providers/index.ts`.
3. Add routing/URL handling in `src/background/index.ts`.
4. Add provider fixtures and E2E coverage in `tests/e2e/fixtures/pages/providers/` and `tests/e2e/extension.spec.ts`.
5. Re-run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run test:e2e`.
