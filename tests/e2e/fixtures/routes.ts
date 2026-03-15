import type { BrowserContext, Route } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

type ProviderMode = 'ready' | 'delayed' | 'missing';
type YouTubeFixture = 'caption' | 'no-transcript' | 'spa' | 'non-watch';

type RouteState = {
  youtubeFixture: YouTubeFixture;
  providers: Record<'chatgpt' | 'gemini' | 'claude', ProviderMode>;
};

export interface RouteController {
  reset(): void;
  setYouTubeFixture(fixture: YouTubeFixture): void;
  setProviderMode(provider: 'chatgpt' | 'gemini' | 'claude', mode: ProviderMode): void;
}

const fixturesDir = path.resolve('tests/e2e/fixtures/pages');
const captionResponse = `<?xml version="1.0" encoding="utf-8" ?><transcript>
  <text start="0.0" dur="1.2">Browser extension tip one.</text>
  <text start="1.2" dur="1.5">Browser extension tip two.</text>
</transcript>`;

export async function registerMockRoutes(context: BrowserContext): Promise<RouteController> {
  const state: RouteState = {
    youtubeFixture: 'caption',
    providers: {
      chatgpt: 'ready',
      gemini: 'ready',
      claude: 'ready'
    }
  };

  await context.route('https://www.youtube.com/**', async (route) => handleYouTubeRoute(route, state));
  await routeProvider(context, 'https://chatgpt.com/', state, 'chatgpt');
  await routeProvider(context, 'https://chatgpt.com/**', state, 'chatgpt');
  await routeProvider(context, 'https://gemini.google.com/', state, 'gemini');
  await routeProvider(context, 'https://gemini.google.com/**', state, 'gemini');
  await routeProvider(context, 'https://claude.ai/', state, 'claude');
  await routeProvider(context, 'https://claude.ai/**', state, 'claude');

  return {
    reset() {
      state.youtubeFixture = 'caption';
      state.providers = {
        chatgpt: 'ready',
        gemini: 'ready',
        claude: 'ready'
      };
    },
    setYouTubeFixture(fixture) {
      state.youtubeFixture = fixture;
    },
    setProviderMode(provider, mode) {
      state.providers[provider] = mode;
    }
  };
}

async function handleYouTubeRoute(route: Route, state: RouteState) {
  const url = new URL(route.request().url());

  if (url.pathname === '/api/timedtext') {
    if (state.youtubeFixture === 'no-transcript') {
      await route.fulfill({ status: 404, body: '' });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'text/xml',
      headers: {
        'access-control-allow-origin': '*'
      },
      body: captionResponse
    });
    return;
  }

  if (url.pathname === '/watch') {
    const requestedFixture = url.searchParams.get('v') === 'fixture-no-transcript'
      ? 'no-transcript'
      : url.searchParams.get('v') === 'fixture-spa'
        ? 'spa'
        : state.youtubeFixture;

    const html = await readFixture(
      requestedFixture === 'no-transcript'
        ? 'youtube/watch-no-transcript.html'
        : requestedFixture === 'spa'
          ? 'youtube/watch-spa.html'
          : 'youtube/watch.html'
    );

    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: templateHtml(html, {
        VIDEO_ID: url.searchParams.get('v') ?? 'fixture-caption',
        TITLE:
          requestedFixture === 'no-transcript' ? 'Fixture Without Transcript' : 'Fixture Caption Video',
        CHANNEL: 'Fixture Channel',
        CAPTION_URL: 'https://www.youtube.com/api/timedtext?v=fixture-caption&lang=en'
      })
    });
    return;
  }

  const html = await readFixture('youtube/non-watch.html');
  await route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: html
  });
}

async function handleProviderRoute(
  route: Route,
  state: RouteState,
  provider: 'chatgpt' | 'gemini' | 'claude'
) {
  const html = await readFixture(`providers/${provider}.html`);
  await route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: templateHtml(html, {
      MODE: state.providers[provider]
    })
  });
}

async function routeProvider(
  context: BrowserContext,
  pattern: string,
  state: RouteState,
  provider: 'chatgpt' | 'gemini' | 'claude'
) {
  await context.route(pattern, async (route) => handleProviderRoute(route, state, provider));
}

async function readFixture(relativePath: string) {
  return readFile(path.join(fixturesDir, relativePath), 'utf8');
}

function templateHtml(html: string, replacements: Record<string, string>) {
  return Object.entries(replacements).reduce(
    (output, [key, value]) => output.replaceAll(`__${key}__`, value),
    html
  );
}
