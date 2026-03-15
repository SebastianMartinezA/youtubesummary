import { beforeEach, describe, expect, it, vi } from 'vitest';

import { YouTubePageController } from '@content/youtube-controller';
import type { TranscriptExtractionResult } from '@transcript/types';

function setupDom(url = 'https://www.youtube.com/watch?v=abc123') {
  document.body.innerHTML = `
    <div id="page-manager">
      <div id="movie_player" class="html5-video-player">
        <div class="ytp-chrome-controls">
          <div class="ytp-right-controls"></div>
        </div>
      </div>
      <script>
        window.ytInitialPlayerResponse = { "videoDetails": { "title": "Mock Video" } };
      </script>
    </div>
  `;
  window.history.replaceState({}, '', url);
}

function successTranscript(): TranscriptExtractionResult {
  return {
    status: 'success',
    reason: null,
    source: 'captions',
    transcriptText: 'One two three',
    transcriptLanguage: 'en',
    segments: [
      { startMs: 0, durationMs: 1000, text: 'One two three' }
    ]
  };
}

describe('YouTubePageController', () => {
  beforeEach(() => {
    setupDom();
  });

  it('mounts a single hover-only button on watch pages', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        allowFallbackWithoutTranscript: false,
        defaultProvider: 'chatgpt'
      }
    });

    await controller.sync();
    await controller.sync();

    const hosts = document.querySelectorAll('[data-yt-summary-host="true"]');
    expect(hosts).toHaveLength(1);

    const host = hosts.item(0);
    const button = host?.shadowRoot?.querySelector('button');
    expect(button?.textContent).toContain('Summarize Video');
    expect(button?.getAttribute('data-visible')).toBe('false');

    document.querySelector('#movie_player')?.dispatchEvent(new MouseEvent('mouseenter'));
    expect(button?.getAttribute('data-visible')).toBe('true');
  });

  it('disables the button when transcript is missing and fallback is disabled', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async (): Promise<TranscriptExtractionResult> => ({
          status: 'missing',
          reason: 'no-captions',
          source: 'none',
          transcriptText: '',
          segments: []
        }))
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        allowFallbackWithoutTranscript: false,
        defaultProvider: 'chatgpt'
      }
    });

    await controller.sync();

    const button = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('button');

    expect(button).toHaveProperty('disabled', true);
    expect(button?.getAttribute('title')).toContain('Transcript unavailable');
  });

  it('removes the button on non-watch pages', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        allowFallbackWithoutTranscript: true,
        defaultProvider: 'chatgpt'
      }
    });

    await controller.sync();
    setupDom('https://www.youtube.com/feed/subscriptions');

    await controller.sync();

    expect(document.querySelector('[data-yt-summary-host="true"]')).toBeNull();
  });

  it('invokes summarize with the configured default provider', async () => {
    const onSummarize = vi.fn(async () => undefined);
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize,
      settings: {
        allowFallbackWithoutTranscript: true,
        defaultProvider: 'gemini'
      }
    });

    await controller.sync();

    const button = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('button');

    button?.dispatchEvent(new MouseEvent('click'));

    expect(onSummarize).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'gemini',
        transcriptText: 'One two three'
      })
    );
  });

  it('reads player response from inline scripts when page globals are unavailable', async () => {
    document.body.innerHTML = `
      <div id="movie_player" class="html5-video-player">
        <div class="ytp-chrome-controls">
          <div class="ytp-right-controls"></div>
        </div>
      </div>
      <script>
        window.ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://captions.example/from-script","languageCode":"en"}]}}};
      </script>
    `;

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        allowFallbackWithoutTranscript: true,
        defaultProvider: 'chatgpt'
      }
    });

    delete (window as typeof window & { ytInitialPlayerResponse?: unknown }).ytInitialPlayerResponse;

    await controller.sync();

    expect(controller['lastTranscriptResult']?.status).toBe('success');
  });
});
