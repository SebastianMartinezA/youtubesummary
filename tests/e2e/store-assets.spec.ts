import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { test, expect } from './fixtures/extension';

const outputDir = path.resolve('docs/webstore/assets');

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await mkdir(outputDir, { recursive: true });
});

test.beforeEach(async ({ extensionContext, routeController, serviceWorker }) => {
  routeController.reset();

  await serviceWorker.evaluate(async () => {
    await chrome.storage.local.set({
      extensionSettings: {
        defaultProvider: 'chatgpt',
        autoSubmit: true,
        summaryStyle: 'concise',
        optionsTheme: 'dark',
        includeMetadata: true,
        preferredLanguage: 'Spanish',
        customPromptInstructions: '',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        reuseProviderTab: false,
        enableClickableTimestamps: true,
        enableExportCopyTools: true,
        enableQuickPromptPresets: true,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false,
        devLogging: false
      }
    });
  });

  await Promise.all(
    extensionContext
      .pages()
      .filter((page) => /^https?:/i.test(page.url()))
      .map((page) => page.close())
  );
});

test('captures the options page screenshot for the store listing', async ({ openOptionsPage }) => {
  const page = await openOptionsPage();
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.locator('[data-advanced-features]').evaluate((details) => {
    details.setAttribute('open', '');
  });

  await page.screenshot({
    path: path.join(outputDir, 'screenshot-options-dark-1280x800.png'),
    fullPage: false
  });
});

test('captures the player button screenshot for the store listing', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);
  await page.locator('#movie_player').hover();
  await expect(page.getByRole('button', { name: /Summarize Video|Resumir video/i })).toBeVisible();

  await page.screenshot({
    path: path.join(outputDir, 'screenshot-player-button-1280x800.png'),
    fullPage: false
  });
});

test('captures the hold menu screenshot for the store listing', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);
  await page.locator('#movie_player').hover();
  await expect(page.getByRole('button', { name: /Summarize Video|Resumir video/i })).toBeVisible();

  await page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector<HTMLButtonElement>('.yt-summary-button');

    if (!button) {
      throw new Error('Summarize button was not found');
    }

    button.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        composed: true,
        button: 2
      })
    );
  });

  await page.waitForTimeout(250);

  await page.screenshot({
    path: path.join(outputDir, 'screenshot-player-menu-1280x800.png'),
    fullPage: false
  });
});

test('captures the small promo tile for the store listing', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();
  await page.setViewportSize({ width: 440, height: 280 });
  await page.goto('about:blank');
  const iconBuffer = await readFile(path.resolve('src/assets/icons/icon-128.png'));
  const iconUrl = `data:image/png;base64,${iconBuffer.toString('base64')}`;

  await page.setContent(`
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <style>
          :root {
            color-scheme: dark;
          }
          * {
            box-sizing: border-box;
          }
          body {
            margin: 0;
            width: 440px;
            height: 280px;
            overflow: hidden;
            font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            background:
              radial-gradient(circle at 18% 22%, rgba(125, 211, 252, 0.18), transparent 28%),
              radial-gradient(circle at 82% 20%, rgba(96, 165, 250, 0.22), transparent 24%),
              linear-gradient(180deg, #0a1220 0%, #111827 100%);
            color: #f8fafc;
          }
          .tile {
            position: relative;
            width: 100%;
            height: 100%;
            padding: 28px;
          }
          .icon-wrap {
            width: 76px;
            height: 76px;
            border-radius: 22px;
            background: rgba(255, 255, 255, 0.04);
            border: 1px solid rgba(148, 163, 184, 0.18);
            display: grid;
            place-items: center;
            box-shadow: 0 18px 40px rgba(2, 6, 23, 0.32);
          }
          .icon-wrap img {
            width: 58px;
            height: 58px;
          }
          h1 {
            margin: 20px 0 8px;
            font-size: 32px;
            line-height: 1.02;
            letter-spacing: -0.03em;
          }
          p {
            margin: 0;
            max-width: 320px;
            font-size: 15px;
            line-height: 1.45;
            color: rgba(226, 232, 240, 0.82);
          }
          .badge {
            position: absolute;
            right: 28px;
            bottom: 28px;
            padding: 8px 12px;
            border-radius: 999px;
            border: 1px solid rgba(148, 163, 184, 0.18);
            background: rgba(15, 23, 42, 0.58);
            color: #cbd5e1;
            font-size: 12px;
            letter-spacing: 0.06em;
            text-transform: uppercase;
          }
        </style>
      </head>
      <body>
        <div class="tile">
          <div class="icon-wrap">
            <img alt="" src="${iconUrl}" />
          </div>
          <h1>Summary for Youtube</h1>
          <p>Summarize YouTube videos from the transcript and open the result in your AI provider of choice.</p>
          <div class="badge">Chrome extension</div>
        </div>
      </body>
    </html>
  `);

  await page.screenshot({
    path: path.join(outputDir, 'small-promo-tile-440x280.png'),
    type: 'png'
  });
});
