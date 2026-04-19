# Chrome Web Store Listing Prep

This file collects the listing copy and policy answers needed to publish `Summary for Youtube`.

## Suggested Name

`Summary for Youtube`

If the exact name is unavailable in the store, use:

- `AI Summary for Youtube`
- `Transcript Summary for Youtube`

## Short Description

Summarize YouTube videos from their transcript and send the result to ChatGPT, Gemini, Claude, DeepSeek, Grok, Kimi, or Z.ai.

## Detailed Description

`Summary for Youtube` adds a compact summarize action directly inside the YouTube player on watch pages.

When you click it, the extension reads the available transcript or captions, builds a clean summary prompt, and opens your selected AI provider with the prompt ready to go. It supports ChatGPT, Gemini, Claude, DeepSeek, Grok, Kimi, and Z.ai.

The extension is designed to stay quiet and reliable:

- works on modern YouTube SPA navigation
- uses a shadow DOM UI to avoid page CSS conflicts
- keeps permissions narrow
- runs entirely locally in the browser
- includes recovery behavior when provider injection fails
- lets you choose provider, summary style, language, and advanced tools

Optional advanced features include clickable timestamps, export/copy tools, quick hold-menu presets, keyboard shortcut support, and copy-only action mode.

No analytics, ads, telemetry, or external backend are used.

Trademark notice: YouTube is a trademark of Google LLC. This extension is independent and is not endorsed by or affiliated with Google or YouTube.

## Single Purpose Statement

The extension's single purpose is to help users summarize YouTube videos by extracting the available transcript or captions and sending a structured summary prompt to the AI provider they choose.

## Category

`Productivity`

## Language

Primary listing language: `English`

You can later localize the store listing if needed.

## Permissions Justification

### `storage`

Used to save extension settings such as:

- default provider
- summary style
- language
- hold-menu configuration
- advanced feature toggles
- recovery state when provider injection fails

### `tabs`

Used to:

- open the selected AI provider
- focus or reuse an existing provider tab when enabled
- deliver the generated prompt to that tab

### Host permissions

- `https://www.youtube.com/*`
  Used to show the summarize control on watch pages and read transcript/caption information.
- provider hosts
  Used only to inject the prompt into the user-selected provider page.

## Privacy / Data Use Answers

These answers should stay accurate with the current codebase:

- Personal or sensitive user data sold: `No`
- Personal or sensitive user data used for creditworthiness or lending: `No`
- Data transferred to servers controlled by the extension developer: `No`
- Remote code used: `No`
- Analytics or telemetry: `No`

### Data handled locally in the browser

- YouTube page URL and metadata
- transcript/caption text when available
- user settings
- prompt recovery state

### Why data is handled

- to build the summary prompt
- to open and populate the chosen provider tab
- to persist user preferences

### Where data goes

The extension itself does not send data to a developer-controlled backend. If the user chooses a provider such as ChatGPT or Gemini, the prompt is inserted into that provider's website inside the user's own browser session.

## Test Instructions For Review

1. Load the unpacked extension from `dist/`.
2. Open a YouTube watch page with captions available.
3. Hover the player controls and click the summary icon.
4. Confirm the extension opens the selected provider with a generated prompt.
5. Open the extension options page from `chrome://extensions`.
6. Change provider, style, language, and hold-menu settings.
7. Return to YouTube and confirm the new settings apply.

## Required Store Assets Checklist

- extension icon: ready from `src/assets/icons/`
- screenshots: generated into `docs/webstore/assets/`
- small promo tile (`440x280`): `docs/webstore/assets/small-promo-tile-440x280.png`
- optional marquee/promo images if you want a richer listing

## URLs To Provide

After your public support and privacy pages are live, use those final public URLs in the Chrome Web Store listing.
