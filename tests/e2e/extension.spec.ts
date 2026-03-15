import { test, expect } from './fixtures/extension';

test.beforeEach(async ({ extensionContext, routeController }) => {
  routeController.reset();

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

  const button = page.getByRole('button', { name: 'Summarize Video' });
  await expect(button).toBeVisible();
  await expect(page.locator('[data-yt-summary-host="true"]')).toHaveCount(1);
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

test('opens the default provider and injects the prompt', async ({ extensionContext }) => {
  const providerPage = await extensionContext.newPage();
  await providerPage.goto('https://chatgpt.com/mock-chatgpt');
  await providerPage.waitForLoadState('domcontentloaded');

  const page = await extensionContext.newPage();

  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  await page.getByRole('button', { name: 'Summarize Video' }).click();

  await expect(providerPage).toHaveURL(/chatgpt\.com\/mock-chatgpt/);
  await expect(providerPage.locator('#prompt-textarea')).toHaveValue(/Fixture Caption Video/);
  await expect(providerPage.locator('#submitted')).toContainText('Browser extension tip one');
});

test('persists settings and routes to Gemini when the default provider changes', async ({
  extensionContext,
  openOptionsPage
}) => {
  const optionsPage = await openOptionsPage();
  await optionsPage.selectOption('[name="defaultProvider"]', 'gemini');
  await optionsPage.click('button[type="submit"]');
  await expect(optionsPage.locator('#status')).toContainText('Saved');

  const providerPage = await extensionContext.newPage();
  await providerPage.goto('https://gemini.google.com/app');
  await providerPage.waitForLoadState('domcontentloaded');

  const page = await extensionContext.newPage();
  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  await page.getByRole('button', { name: 'Summarize Video' }).click();

  await expect(providerPage).toHaveURL(/gemini\.google\.com\/app/);
  await expect(providerPage.locator('[role="textbox"]')).toContainText('Fixture Caption Video');
});

test('disables the button when the transcript is unavailable and fallback is disabled', async ({
  extensionContext,
  routeController
}) => {
  routeController.setYouTubeFixture('no-transcript');

  const page = await extensionContext.newPage();
  await page.goto('https://www.youtube.com/watch?v=fixture-no-transcript');
  await page.locator('#movie_player').hover();

  const button = page.getByRole('button', { name: 'Summarize Video' });
  await expect(button).toBeDisabled();
});

test('stores recovery state when provider injection cannot find a composer', async ({
  extensionContext,
  routeController,
  readStorage
}) => {
  routeController.setProviderMode('chatgpt', 'missing');

  const providerPage = await extensionContext.newPage();
  await providerPage.goto('https://chatgpt.com/mock-chatgpt');
  await providerPage.waitForLoadState('domcontentloaded');

  const page = await extensionContext.newPage();
  await page.goto('https://www.youtube.com/watch?v=fixture-caption');
  await page.locator('#movie_player').hover();

  await page.getByRole('button', { name: 'Summarize Video' }).click();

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
