import { test as base, chromium, expect } from '@playwright/test';
import type { BrowserContext, Page, Worker } from '@playwright/test';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { registerMockRoutes, type RouteController } from './routes';

type WorkerFixtures = {
  extensionContext: BrowserContext;
  extensionId: string;
  serviceWorker: Worker;
  routeController: RouteController;
};

type TestFixtures = {
  openOptionsPage: () => Promise<Page>;
  readStorage: <T>(key: string) => Promise<T | undefined>;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  extensionContext: [
    async ({}, use) => {
      const extensionPath = path.resolve('dist');
      const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'yt-summary-extension-'));

      const extensionContext = await chromium.launchPersistentContext(userDataDir, {
        channel: 'chromium',
        headless: process.env.CI === 'true',
        serviceWorkers: 'allow',
        args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`]
      });

      await use(extensionContext);
      await extensionContext.close();
    },
    { scope: 'worker' }
  ],

  serviceWorker: [
    async ({ extensionContext }, use) => {
      let [serviceWorker] = extensionContext.serviceWorkers();
      if (!serviceWorker) {
        serviceWorker = await extensionContext.waitForEvent('serviceworker');
      }

      await use(serviceWorker);
    },
    { scope: 'worker' }
  ],

  extensionId: [
    async ({ serviceWorker }, use) => {
      await use(serviceWorker.url().split('/')[2] ?? '');
    },
    { scope: 'worker' }
  ],

  routeController: [
    async ({ extensionContext }, use) => {
      const controller = await registerMockRoutes(extensionContext);
      await use(controller);
    },
    { scope: 'worker', auto: true }
  ],

  openOptionsPage: async ({ extensionContext, extensionId }, use) => {
    await use(async () => {
      const page = await extensionContext.newPage();
      await page.goto(`chrome-extension://${extensionId}/options/index.html`);
      return page;
    });
  },

  readStorage: async ({ serviceWorker }, use) => {
    await use(async <T>(key: string) => {
      const result = await serviceWorker.evaluate(async (storageKey) => {
        const stored = await chrome.storage.local.get(storageKey);
        return stored[storageKey];
      }, key);
      return result as T | undefined;
    });
  }
});

export { expect };
