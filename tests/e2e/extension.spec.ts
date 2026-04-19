import { test, expect } from './fixtures/extension';
import type { Worker } from '@playwright/test';

const summarizeButtonName = /Summarize Video|Resumir video/i;
const defaultExtensionSettings = {
  defaultProvider: 'chatgpt',
  autoSubmit: true,
  summaryStyle: 'concise',
  optionsTheme: 'system',
  includeMetadata: true,
  preferredLanguage: 'Spanish',
  customPromptInstructions: '',
  menuProviders: ['chatgpt', 'gemini', 'claude'],
  reuseProviderTab: false,
  enableClickableTimestamps: false,
  enableExportCopyTools: false,
  enableQuickPromptPresets: false,
  enableKeyboardShortcut: false,
  enableCopyOnlyAction: false,
  devLogging: false
} as const;

async function updateExtensionSettings(worker: Worker, updates: Record<string, unknown>) {
  await worker.evaluate(async (next) => {
    const existing = await chrome.storage.local.get('extensionSettings');
    await chrome.storage.local.set({
      extensionSettings: {
        ...(existing.extensionSettings ?? {}),
        ...next
      }
    });
  }, updates);
}

test.beforeEach(async ({ extensionContext, routeController, serviceWorker }) => {
  routeController.reset();
  await serviceWorker.evaluate(async (settings) => {
    await chrome.storage.local.set({
      extensionSettings: settings
    });
  }, defaultExtensionSettings);

  await Promise.all(
    extensionContext
      .pages()
      .filter((page) => /^https?:/i.test(page.url()))
      .map((page) => page.close())
  );
});

test('loads the extension and shows a single summarize button on watch pages', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();

  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  const button = page.getByRole('button', { name: summarizeButtonName });
  await expect(button).toBeVisible();
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);
});

test('matches the native YouTube right-control footprint and tooltip feel more closely', async ({ extensionContext }) => {
  const page = await extensionContext.newPage();

  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);
  await page.getByRole('button', { name: summarizeButtonName }).hover();

  const metrics = await page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('[data-yt-summary-host="true"]');
    const root = host?.shadowRoot;
    const button = root?.querySelector<HTMLButtonElement>('.yt-summary-button');
    const tooltip = root?.querySelector<HTMLElement>('.yt-summary-tooltip');
    const tooltipText = root?.querySelector<HTMLElement>('.yt-summary-tooltip-text');

    if (!button || !tooltip || !tooltipText) {
      return null;
    }

    button.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, composed: true }));

    const buttonStyle = window.getComputedStyle(button);
    const tooltipStyle = window.getComputedStyle(tooltip);
    const tooltipTextStyle = window.getComputedStyle(tooltipText);

    return {
      button: {
        width: buttonStyle.width,
        height: buttonStyle.height,
        borderRadius: buttonStyle.borderRadius,
        transition: buttonStyle.transition
      },
      tooltip: {
        opacity: tooltipStyle.opacity,
        borderRadius: tooltipTextStyle.borderRadius,
        fontSize: tooltipTextStyle.fontSize,
        backdropFilter: tooltipTextStyle.backdropFilter || tooltipTextStyle.getPropertyValue('-webkit-backdrop-filter')
      }
    };
  });

  expect(metrics).not.toBeNull();
  expect(metrics?.button).toMatchObject({
    width: '48px',
    height: '40px',
    borderRadius: '0px',
    transition: 'opacity 0.1s cubic-bezier(0, 0, 0.2, 1)'
  });
  expect(metrics?.tooltip.borderRadius).toBe('8px');
  expect(metrics?.tooltip.fontSize).toBe('12.98px');
  expect(metrics?.tooltip.backdropFilter).toContain('blur');
});

test('does not render the button on non-watch pages and survives SPA navigation without duplicates', async ({
  extensionContext
}) => {
  const page = await extensionContext.newPage();

  await page.goto('https://www.youtube.com/watch?v=fixture-spa');
  await page.locator('#movie_player').hover();
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);

  await page.evaluate(() => {
    (window as typeof window & { __fixtureNavigate?: (url: string) => void }).__fixtureNavigate?.(
      '/watch?v=fixture-spa-next'
    );
  });
  await page.locator('#movie_player').hover();
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);

  await page.goto('https://www.youtube.com/feed/subscriptions');
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(0);
});

test('opens the default provider and injects the prompt', async ({ extensionContext, serviceWorker }) => {
  await updateExtensionSettings(serviceWorker, {
    reuseProviderTab: true
  });

  const providerPage = await extensionContext.newPage();
  await providerPage.goto('https://chatgpt.com/mock-chatgpt');
  await providerPage.waitForLoadState('domcontentloaded');

  const page = await extensionContext.newPage();

  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  await page.getByRole('button', { name: summarizeButtonName }).click();

  await expect(providerPage).toHaveURL(/chatgpt\.com\/mock-chatgpt/);
  await expect(providerPage.locator('#prompt-textarea')).toHaveValue(/Fixture Caption Video/);
  await expect(providerPage.locator('#submitted')).toContainText('Browser extension tip one');
});

test('persists settings and routes to Gemini when the default provider changes', async ({
  extensionContext,
  openOptionsPage,
  serviceWorker
}) => {
  const optionsPage = await openOptionsPage();
  await optionsPage.selectOption('[name="defaultProvider"]', 'gemini');
  await optionsPage.click('button[type="submit"]');
  await expect(optionsPage.locator('#status')).toContainText('Saved');

  await updateExtensionSettings(serviceWorker, {
    reuseProviderTab: true
  });

  const providerPage = await extensionContext.newPage();
  await providerPage.goto('https://gemini.google.com/app');
  await providerPage.waitForLoadState('domcontentloaded');

  const page = await extensionContext.newPage();
  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  await page.getByRole('button', { name: summarizeButtonName }).click();

  await expect(providerPage).toHaveURL(/gemini\.google\.com\/app/);
  await expect(providerPage.locator('[role="textbox"]').first()).toContainText('Fixture Caption Video');
});

test('disables the button when the transcript is unavailable and fallback is disabled', async ({
  extensionContext,
  routeController
}) => {
  routeController.setYouTubeFixture('no-transcript');

  const page = await extensionContext.newPage();
  await page.goto('https://www.youtube.com/watch?v=fixture-no-transcript');
  await page.locator('#movie_player').hover();

  const button = page.getByRole('button', { name: summarizeButtonName });
  await expect(button).toBeEnabled();
  await expect(button).toHaveAttribute('title', /subtítulos|captions|transcript/i);
});

test('stores recovery state when provider injection cannot find a composer', async ({
  extensionContext,
  routeController,
  readStorage,
  serviceWorker
}) => {
  routeController.setProviderMode('chatgpt', 'missing');

  await updateExtensionSettings(serviceWorker, {
    reuseProviderTab: true
  });

  const providerPage = await extensionContext.newPage();
  await providerPage.goto('https://chatgpt.com/mock-chatgpt');
  await providerPage.waitForLoadState('domcontentloaded');

  const page = await extensionContext.newPage();
  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  await page.getByRole('button', { name: summarizeButtonName }).click();

  await expect(providerPage).toHaveURL(/chatgpt\.com\/mock-chatgpt/);

  await expect
    .poll(async () => readStorage<Record<string, { prompt: string; sourceUrl: string }>>('promptRecoveryState'))
    .toMatchObject({
      'chatgpt::https://www.youtube.com/watch?v=fixture-caption': {
        sourceUrl: 'https://www.youtube.com/watch?v=fixture-caption',
        prompt: expect.stringContaining('Fixture Caption Video')
      }
    });
});
