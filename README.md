# Summary for Youtube

Chrome Extension (Manifest V3) that adds a hover-only `Summarize Video` control to YouTube watch pages, extracts the available transcript, and sends a structured summary prompt to your AI provider of choice.

Supported providers:

- ChatGPT
- Gemini
- Claude
- DeepSeek
- Grok
- Kimi
- Z.ai

The extension runs locally in the browser. It does not use analytics, ads, telemetry, or a developer-controlled backend.

![Summary for Youtube button inside the YouTube player](docs/webstore/assets/screenshot-player-button-1280x800.png)

## Why this project exists

Watching a long YouTube video and then manually copying transcripts into an AI chat is slow and repetitive. `Summary for Youtube` keeps that flow inside the player:

- hover the YouTube player
- click `Summarize Video`
- open the selected provider with a ready-to-send prompt

The goal is simple: turn an available YouTube transcript into a clean summary workflow with as little friction as possible.

## What it does

- Adds a compact summarize action directly on YouTube watch pages.
- Extracts the transcript from caption tracks first, then falls back to the visible transcript DOM.
- Builds a deterministic prompt based on transcript, metadata, summary style, and output language.
- Opens or reuses the selected provider tab and injects the prompt there.
- Keeps recovery state if provider injection fails so the request is not silently lost.
- Supports modern YouTube SPA navigation without remounting duplicate UI.
- Keeps the UI isolated in a `ShadowRoot` so YouTube styles do not break the extension.

## Optional advanced features

All advanced features are opt-in and disabled by default:

- `Clickable timestamps`: asks the prompt to cite timestamps when useful and includes linked timestamps in Markdown exports.
- `Export / copy tools`: adds hold-menu tools to copy the prompt or transcript and export the transcript as Markdown or text.
- `Quick prompt presets in hold menu`: mixes providers with fast presets such as `Super concise`, `Concise`, `Bullets`, and `Detailed`.
- `Keyboard shortcut`: enables the Chrome command for the primary summarize action when configured in options.
- `Copy-only primary action`: makes the short click copy the cleaned transcript instead of opening a provider tab.

## How it works

1. Open a YouTube watch page.
2. Hover the player controls and click the summarize button.
3. The extension checks whether a transcript is available.
4. It extracts and normalizes the transcript.
5. It builds a prompt using your selected settings.
6. It opens your chosen AI provider and places the prompt in the composer.

If no transcript is available, the action is disabled by default and the UI explains why.

## Screenshot

![Summary for Youtube hold menu and quick actions](docs/webstore/assets/screenshot-player-menu-1280x800.png)

## Privacy and permissions

Permissions are intentionally narrow:

- `storage`: saves extension settings and prompt recovery state.
- `tabs`: opens provider tabs, optionally reuses them, and routes prompt payloads to the correct tab.
- `https://www.youtube.com/*`: injects the YouTube watch-page content script and reads transcript information in-page.
- provider host permissions: inject the prompt only into supported provider pages.
- `commands`: enables an optional keyboard shortcut for the primary action.

What the extension does not do:

- no remote code
- no telemetry
- no analytics
- no ads
- no developer-controlled backend

If you choose a provider such as ChatGPT or Gemini, the generated prompt is inserted into that provider's website in your own browser session.

## Install for development

### 1. Install dependencies

```bash
npm install
```

### 2. Build the extension

```bash
npm run build
```

### 3. Load it in Chrome

1. Open `chrome://extensions`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select the repo `dist/` directory.

## Daily development commands

```bash
npm run dev
npm run lint
npm run typecheck
npm run test
npm run test:regression
npm run test:e2e
npm run package
```

Useful verification flows:

- `npm run verify`: lint + regression suite + typecheck + build
- `npm run verify:regression`: regression suite + typecheck + build
- `npm run assets:webstore`: build and generate Chrome Web Store screenshots/promo assets

The packaged Chrome Web Store upload artifact is written to:

```text
artifacts/youtube-digest-extension.zip
```

## Project structure

```text
.
├── docs/
├── scripts/
├── src/
│   ├── background/
│   ├── content/
│   ├── options/
│   ├── prompt/
│   ├── providers/
│   ├── shared/
│   ├── transcript/
│   └── manifest.json
├── tests/
│   ├── background/
│   ├── content/
│   ├── e2e/
│   ├── options/
│   ├── prompt/
│   ├── providers/
│   ├── shared/
│   └── transcript/
├── playwright.config.ts
└── package.json
```

## Architecture overview

Core runtime files:

- `src/content/youtube-content.ts`: bootstraps the YouTube watch-page controller, handles SPA rerenders, and forwards summarize actions to the background worker.
- `src/content/youtube-controller.ts`: mounts the player overlay, keeps the button idempotent, checks transcript availability, powers the provider/preset/tools hold menu, and prepares summarize or copy/export actions.
- `src/background/index.ts`: stores recovery state, resolves provider targets, reuses tabs when configured, and retries prompt delivery until the provider content script is ready.
- `src/content/provider-content.ts`: receives provider injection messages, applies adapter heuristics, submits when configured, and falls back to recovery storage or clipboard when injection fails.
- `src/transcript/*`: transcript extraction using caption tracks first and DOM fallback second.
- `src/prompt/builder.ts`: deterministic prompt generation based on transcript, metadata, style, and language settings.
- `src/options/*`: options page for provider, prompt settings, theme, hold-menu configuration, and advanced opt-in features.

Isolation choices:

- UI is mounted in an open `ShadowRoot`.
- No global CSS or CSS reset is injected into YouTube or provider pages.
- No browser APIs are monkey-patched.
- Mutation observation is debounced and limited to the YouTube content layer.

## Transcript extraction strategy

The extension uses a layered strategy:

1. Read YouTube caption-track metadata exposed on the watch page.
2. Fetch and parse caption XML when a track URL is available.
3. Normalize the transcript into clean plain text while preserving ordered segments internally.
4. Fall back to the visible transcript DOM when caption tracks are not available.
5. If nothing is available, disable the button and show a clear reason.

## End-to-end coverage

The Playwright suite loads the unpacked extension into a persistent Chromium context and routes real-origin requests to local fixtures for:

- YouTube watch pages with caption tracks
- YouTube watch pages without a transcript
- YouTube SPA-like navigation
- ChatGPT, Gemini, and Claude mock pages
- provider failure and recovery flows

The unit and integration suite also covers:

- advanced feature defaults and settings persistence
- prompt behavior for clickable timestamps
- hold-menu provider filtering and mixed preset rendering
- copy-only primary action
- keyboard shortcut gating in the background worker

Artifacts are retained on failure:

- trace
- screenshot
- video

## Publishing helpers

This repo already includes documentation and assets for shipping:

- [Chrome Web Store listing copy](docs/webstore/listing.md)
- [Release checklist](docs/webstore/release-checklist.md)
- [Privacy policy draft](docs/webstore/privacy-policy.md)
- [Support page draft](docs/webstore/support.md)
- [GitHub Pages privacy page](docs/webstore/privacy.html)
- [GitHub Pages support page](docs/webstore/support.html)
- [Contribution guide](CONTRIBUTING.md)

Before public release, make sure the final support/privacy URLs, license, and maintainer presentation match how you want to publish the project.

## Known limitations

- Provider UIs change often, so adapter heuristics may need refreshes over time.
- Transcript extraction currently focuses on standard watch pages, not all live/DVR edge cases.
- Clipboard fallback depends on browser permissions and page capabilities at runtime.
- The options page does not yet include an inline provider connection test tool.

## Add a new provider

1. Add a new provider id in `src/shared/types.ts`.
2. Extend the adapter definitions in `src/providers/index.ts`.
3. Add routing and URL handling in `src/background/index.ts`.
4. Add provider fixtures and E2E coverage in `tests/e2e/fixtures/pages/providers/` and `tests/e2e/extension.spec.ts`.
5. Re-run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run test:e2e`.

## License

[MIT](LICENSE)
