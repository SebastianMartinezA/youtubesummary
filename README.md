# Summary for Youtube

Chrome Extension Manifest V3 that adds a hover-only `Summarize Video` control to YouTube watch pages, extracts the transcript when available, and sends a structured summary prompt to ChatGPT, Gemini, Claude, DeepSeek, Grok, Kimi, or Z.ai.

## Architecture

### Runtime

- `src/content/youtube-content.ts`: bootstraps the YouTube watch-page controller, handles SPA rerenders, and forwards summarize actions to the background worker.
- `src/content/youtube-controller.ts`: mounts the player overlay inside a `ShadowRoot`, keeps the button idempotent, checks transcript availability, powers the provider/preset/tools hold menu, and prepares summarize or copy/export actions.
- `src/background/index.ts`: stores recovery state, resolves provider targets, reuses tabs when configured, and retries prompt delivery until the provider content script is ready.
- `src/content/provider-content.ts`: receives provider injection messages, applies adapter heuristics, submits when configured, and falls back to recovery storage/clipboard if injection fails.
- `src/providers/*`: adapter contract and provider-specific heuristics for composer and submit detection.
- `src/transcript/*`: transcript extraction using caption tracks first and DOM fallback second.
- `src/prompt/builder.ts`: deterministic prompt generation based on transcript, metadata, style, and language settings.
- `src/options/*`: extension options page for provider, prompt settings, theme, hold-menu configuration, and advanced opt-in features.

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
- `https://chat.deepseek.com/*`: injects the DeepSeek provider content script.
- `https://grok.com/*`: injects the Grok provider content script.
- `https://www.kimi.com/*`: injects the Kimi provider content script.
- `https://chat.z.ai/*`: injects the Z.ai provider content script.
- `commands`: exposes an optional keyboard shortcut for the primary summarize action when the user enables it in options.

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
- DeepSeek
- Grok
- Kimi
- Z.ai

## Advanced Features

All advanced features are opt-in and disabled by default:

- `Clickable timestamps`: asks the prompt to cite timestamps when useful and includes linked timestamps in Markdown exports.
- `Export / copy tools`: adds hold-menu tools to copy the prompt or transcript and export the transcript as Markdown or text.
- `Quick prompt presets in hold menu`: mixes providers with fast summary presets such as `Super concise`, `Concise`, `Bullets`, and `Detailed`.
- `Keyboard shortcut`: enables the Chrome command for the current YouTube watch page when configured in options.
- `Copy-only primary action`: makes the short click copy the cleaned transcript instead of opening a provider tab.

If adapter injection fails, the prompt is kept in recovery storage so the request can be recovered instead of silently disappearing.

## Project Structure

```text
.
├── docs/
├── playwright.config.ts
├── scripts/
├── src/
│   ├── background/
│   ├── content/
│   ├── manifest.json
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

Critical regression suite:

```bash
npm run test:regression
```

Regression verification before shipping:

```bash
npm run verify:regression
```

End-to-end tests:

```bash
npm run test:e2e
```

Package the built extension:

```bash
npm run package
```

The packaged Chrome Web Store upload artifact is written to:

```text
artifacts/youtube-digest-extension.zip
```

Generate Chrome Web Store screenshots and promo tile:

```bash
npm run assets:webstore
```

## Load As Unpacked Extension

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable `Developer mode`.
4. Choose `Load unpacked`.
5. Select the repo `dist/` directory.

## GitHub And Chrome Web Store Prep

This repo includes publication helpers:

- GitHub Actions CI: [.github/workflows/ci.yml](.github/workflows/ci.yml)
- Chrome Web Store listing copy: [docs/webstore/listing.md](docs/webstore/listing.md)
- Release checklist: [docs/webstore/release-checklist.md](docs/webstore/release-checklist.md)
- Privacy policy draft: [docs/webstore/privacy-policy.md](docs/webstore/privacy-policy.md)
- GitHub Pages-ready privacy page: [docs/webstore/privacy.html](docs/webstore/privacy.html)
- GitHub Pages-ready support page: [docs/webstore/support.html](docs/webstore/support.html)
- Store assets generator: [tests/e2e/store-assets.spec.ts](tests/e2e/store-assets.spec.ts)

Before public release, publish your final support/privacy URLs and confirm the repo license and public maintainer name match how you want to present the project.

## Playwright End-to-End Coverage

The E2E suite loads the unpacked extension into a persistent Chromium context and routes real-origin requests to local fixtures for:

- YouTube watch pages with caption tracks
- YouTube watch pages without a transcript
- YouTube SPA-like navigation
- ChatGPT, Gemini, and Claude mock pages
- provider failure and recovery flows

The unit/integration suite also covers:

- advanced feature defaults and settings persistence
- prompt behavior for clickable timestamps
- hold-menu provider filtering and mixed preset rendering
- copy-only primary action
- keyboard shortcut gating in the background worker

The dedicated regression suite is intentionally smaller than `npm run test` and focuses on the flows that have broken in real usage:

- manifest/source packaging invariants
- settings persistence and options-page behavior
- player button readiness and summarize failure feedback
- background tab routing and provider delivery
- transcript extraction normalization
- prompt-builder invariants for summary styles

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
