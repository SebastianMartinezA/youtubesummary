# YouTube Summary Extension Design

**Date:** 2026-03-15

## Goal

Build a production-ready Chrome Manifest V3 extension that adds a hover-only `Summarize Video` control to YouTube watch pages, extracts the transcript when available, routes the generated summary prompt to ChatGPT, Gemini, or Claude, and degrades safely when transcript or provider automation is unavailable.

## User Experience

- The extension activates only on YouTube watch pages.
- A `Summarize Video` button appears inside the video player overlay when the player is hovered.
- Left click sends the current video to the configured default provider.
- Provider, summary style, language, metadata inclusion, auto-submit, transcript fallback behavior, and tab reuse are configurable from an options page.
- If the transcript is unavailable and fallback is disabled, the button is disabled and the user gets a clear explanation.
- If provider injection or auto-submit fails, the prompt is copied to the clipboard when possible, persisted for recovery, and the user receives a clear status message.

## Architecture

### Background Service Worker

- Stores and validates settings defaults.
- Opens or reuses provider tabs.
- Persists prompt recovery state keyed by provider and source video.
- Coordinates messages between YouTube and provider content scripts.

### YouTube Content Layer

- Detects watch-page lifecycle across YouTube SPA navigation.
- Mounts a hover-only overlay button in a `ShadowRoot`.
- Extracts transcript and metadata using a primary caption-track strategy plus DOM fallback.
- Shows local status toasts without mutating global page styles.

### Provider Content Layer

- Loads only on provider host permissions.
- Implements provider-specific heuristics for ready/input/submit detection.
- Accepts prompt payloads from the background worker.
- Uses layered detection and bounded retries.

### Shared Domain Modules

- `PromptBuilder` composes a deterministic prompt from transcript, metadata, and user settings.
- `ExtensionState` encapsulates storage access and schema validation.
- Shared message contracts and logging utilities keep background/content/provider layers aligned.

## Transcript Extraction

### Primary Strategy

- Read structured caption information from YouTube page data and caption tracks when available.
- Fetch caption XML/JSON from track URLs via page-origin requests from the content script.
- Normalize segments into ordered transcript text and internal timestamped records.

### Fallback Strategy

- Read transcript text from the visible transcript panel if the structured path fails.
- Normalize whitespace, repeated cues, and unusual formatting.

### Failure Handling

- Return structured failure reasons such as `no-captions`, `fetch-failed`, or `transcript-empty`.
- Disable the action if fallback without transcript is disabled.
- Optionally build a context-only fallback prompt when the setting permits it.

## Provider Adapters

Each adapter exposes:

- provider id and target URL
- ready detection
- composer detection using semantic selectors and contenteditable heuristics
- submit detection using visible enabled actions
- injection method
- bounded retry policy
- failure result with recovery guidance

Supported adapters:

- ChatGPT
- Gemini
- Claude

## Robustness Rules

- No global CSS injection.
- No monkey-patching or page-global overrides.
- Idempotent mounting and listener registration.
- Debounced `MutationObserver` usage only around watch-page/player detection.
- Shadow DOM encapsulation for extension UI.
- Defensive storage access with schema migration-ready defaults.
- Development logging gated by build mode.

## Testing Strategy

### Unit / Integration

- Prompt generation permutations.
- Settings serialization and recovery state.
- Transcript normalization from caption-track and DOM fallback inputs.
- Provider heuristics against DOM fixtures.

### End-to-End

- Load unpacked MV3 extension in Chromium persistent context.
- Verify button behavior on fixture watch pages.
- Verify no duplicate mounts across SPA navigation and DOM churn.
- Verify provider page injection on mock ChatGPT/Gemini/Claude fixtures.
- Verify clipboard/recovery fallback when submit is unavailable.

## Permissions

- `storage`: settings and recovery state.
- `tabs`: open and locate provider tabs for reuse.
- Narrow `host_permissions` for `youtube.com`, `chatgpt.com`, `gemini.google.com`, and `claude.ai`.

No analytics, remote code, or external backend services are used.
