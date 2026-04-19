import { beforeEach, describe, expect, it, vi } from 'vitest';

import { YouTubePageController } from '@content/youtube-controller';
import type { TranscriptExtractInput, TranscriptExtractionResult } from '@transcript/types';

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

function setupDomWithTranscriptSignals(url = 'https://www.youtube.com/watch?v=abc123') {
  document.body.innerHTML = `
    <div id="page-manager">
      <div id="movie_player" class="html5-video-player">
        <div class="ytp-chrome-controls">
          <div class="ytp-right-controls"></div>
        </div>
      </div>
      <script>
        window.ytInitialPlayerResponse = {
          "videoDetails": { "title": "Mock Video" },
          "captions": {
            "playerCaptionsTracklistRenderer": {
              "captionTracks": [{ "baseUrl": "https://example.com/transcript" }]
            }
          }
        };
      </script>
    </div>
  `;
  window.history.replaceState({}, '', url);
}

function successTranscript(): Extract<TranscriptExtractionResult, { status: 'success' }> {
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
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(async () => undefined)
      }
    });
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
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();
    await controller.sync();

    const hosts = document.querySelectorAll('[data-yt-summary-host="true"]');
    expect(hosts).toHaveLength(1);

    const host = hosts.item(0);
    const button = host?.shadowRoot?.querySelector('button');
    const tooltip = host?.shadowRoot?.querySelector('.yt-summary-tooltip');
    expect(button?.textContent).toContain('Summarize Video');
    expect(button?.getAttribute('data-visible')).toBe('false');
    expect(tooltip?.textContent).toBe('Summarize Video');

    document.querySelector('#movie_player')?.dispatchEvent(new MouseEvent('mouseenter'));
    expect(button?.getAttribute('data-visible')).toBe('true');
  });

  it('localizes the hover tooltip from the browser language', async () => {
    const languageGetter = vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('es-AR');

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector('button');
    const tooltip = host?.shadowRoot?.querySelector('.yt-summary-tooltip');

    expect(button?.getAttribute('aria-label')).toBe('Resumir video');
    expect(button?.title).toBe('Resumir video (mantener para elegir proveedor)');
    expect(tooltip?.textContent).toBe('Resumir video');

    languageGetter.mockRestore();
  });

  it('keeps the button clickable to explain when transcript is unavailable', async () => {
    const onSummarize = vi.fn(async () => undefined);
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
      onSummarize,
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const button = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('button');
    const toast = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('.yt-summary-toast');

    expect(button).toHaveProperty('disabled', false);
    expect(button?.getAttribute('title')).toContain('No transcript or captions are available');

    button?.dispatchEvent(new MouseEvent('click'));

    expect(onSummarize).not.toHaveBeenCalled();
    expect(toast?.getAttribute('data-visible')).toBe('true');
  });

  it('shows a specific missing-transcript reason when transcript loading fails', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async (): Promise<TranscriptExtractionResult> => ({
          status: 'missing',
          reason: 'fetch-failed',
          source: 'none',
          transcriptText: '',
          segments: []
        }))
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const button = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('button');

    expect(button?.getAttribute('title')).toContain('could not be loaded');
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
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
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
        defaultProvider: 'gemini',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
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

  it('does not wait for a stalled page bridge when transcript extraction already succeeded', async () => {
    setupDomWithTranscriptSignals();
    vi.useFakeTimers();

    let settled = false;
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      readTranscriptFromBridge: vi.fn(
        () => new Promise<null>(() => undefined)
      ),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    void controller.sync().then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(700);

    expect(settled).toBe(true);
    const button = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('button');
    expect(button?.getAttribute('data-state')).toBe('ready');
    vi.useRealTimers();
  });

  it('reuses expensive transcript work across repeated syncs on the same watch video', async () => {
    setupDomWithTranscriptSignals();

    const extract = vi.fn(async () => successTranscript());
    const readTranscriptFromBridge = vi.fn(async () => null);
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract
      },
      onSummarize: vi.fn(async () => undefined),
      readTranscriptFromBridge,
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();
    await controller.sync();
    await controller.sync();

    expect(extract).toHaveBeenCalledTimes(1);
    expect(readTranscriptFromBridge).toHaveBeenCalledTimes(1);
  });

  it('invalidates cached transcript work when the watch video changes', async () => {
    setupDomWithTranscriptSignals('https://www.youtube.com/watch?v=abc123');

    const extract = vi.fn(async ({ url }: TranscriptExtractInput): Promise<TranscriptExtractionResult> => {
      const result = successTranscript();
      return {
        status: 'success',
        reason: null,
        source: result.source,
        transcriptLanguage: result.transcriptLanguage,
        segments: result.segments,
        transcriptText: url
      };
    });

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract
      },
      onSummarize: vi.fn(async () => undefined),
      readTranscriptFromBridge: vi.fn(async () => null),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    setupDomWithTranscriptSignals('https://www.youtube.com/watch?v=next456');
    await controller.sync();

    expect(extract).toHaveBeenCalledTimes(2);
    expect(controller['lastTranscriptResult']).toEqual(
      expect.objectContaining({
        transcriptText: 'https://www.youtube.com/watch?v=next456'
      })
    );
  });

  it('refreshes cached video metadata when the watch video changes', async () => {
    setupDomWithTranscriptSignals('https://www.youtube.com/watch?v=abc123');
    document.body.insertAdjacentHTML('beforeend', '<div id="channel-name"><a href="/@fixture">First Channel</a></div>');
    document.title = 'First Title - YouTube';
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', 'First Title');
    (document.querySelector('#channel-name a, ytd-channel-name a') as HTMLAnchorElement).textContent =
      'First Channel';

    const onSummarize = vi.fn(async () => undefined);
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize,
      readTranscriptFromBridge: vi.fn(async () => null),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude']
      }
    });

    await controller.sync();
    await controller.triggerPrimaryAction();

    setupDomWithTranscriptSignals('https://www.youtube.com/watch?v=next456');
    document.body.insertAdjacentHTML('beforeend', '<div id="channel-name"><a href="/@fixture">Second Channel</a></div>');
    document.title = 'Second Title - YouTube';
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', 'Second Title');
    (document.querySelector('#channel-name a, ytd-channel-name a') as HTMLAnchorElement).textContent =
      'Second Channel';

    await controller.sync();
    await controller.triggerPrimaryAction();

    expect(onSummarize).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        title: 'Second Title',
        channelName: 'Second Channel'
      })
    );
  });

  it('shows a toast when summarize dispatch fails instead of failing silently', async () => {
    const onSummarize = vi.fn(async () => {
      throw new Error('Unable to deliver prompt to provider tab');
    });
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize,
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector('button');
    const toast = host?.shadowRoot?.querySelector('.yt-summary-toast');

    button?.dispatchEvent(new MouseEvent('click'));
    await Promise.resolve();
    await Promise.resolve();

    expect(onSummarize).toHaveBeenCalled();
    expect(toast?.getAttribute('data-visible')).toBe('true');
  });

  it('shows only selected providers plus quick presets in the hold menu when presets are enabled', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'grok', 'kimi'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: true,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector('button');
    const menu = host?.shadowRoot?.querySelector('.yt-summary-menu') as HTMLElement | null;

    button?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));

    expect(menu?.dataset.open).toBe('true');
    expect(menu?.textContent).toContain('ChatGPT');
    expect(menu?.textContent).toContain('Grok');
    expect(menu?.textContent).toContain('Kimi');
    expect(menu?.textContent).not.toContain('Gemini');
    expect(menu?.textContent).toContain('Quick presets');
    expect(menu?.textContent).toContain('Bullets');
  });

  it('treats providers as sticky selection when quick presets are enabled', async () => {
    const onSummarize = vi.fn(async () => undefined);
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize,
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: true,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector('button') as HTMLButtonElement;
    const menu = host?.shadowRoot?.querySelector('.yt-summary-menu') as HTMLElement | null;

    button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));

    const geminiChip = Array.from(
      host?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.yt-summary-provider-chip') ?? []
    ).find((item) => item.dataset.providerId === 'gemini');

    geminiChip?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onSummarize).not.toHaveBeenCalled();
    expect(menu?.dataset.open).toBe('true');

    const selectedChip = host?.shadowRoot?.querySelector<HTMLButtonElement>('.yt-summary-provider-chip[aria-pressed="true"]');
    expect(selectedChip?.dataset.providerId).toBe('gemini');

    const bulletsPreset = Array.from(
      host?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.yt-summary-menu-item') ?? []
    ).find((item) => item.dataset.menuKind === 'preset' && item.dataset.menuId === 'bullets');

    bulletsPreset?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onSummarize).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'gemini',
        summaryStyleOverride: 'bullets',
        transcriptText: 'One two three'
      })
    );

    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(onSummarize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        provider: 'gemini',
        transcriptText: 'One two three'
      })
    );
  });

  it('copies the transcript instead of summarizing when copy-only is enabled', async () => {
    const onSummarize = vi.fn(async () => undefined);
    const clipboardWrite = vi.fn(async () => undefined);
    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: clipboardWrite
      }
    });

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize,
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: true
      }
    });

    await controller.sync();

    const button = document
      .querySelector('[data-yt-summary-host="true"]')
      ?.shadowRoot?.querySelector('button');

    button?.dispatchEvent(new MouseEvent('click'));

    expect(clipboardWrite).toHaveBeenCalledWith('One two three');
    expect(onSummarize).not.toHaveBeenCalled();
  });

  it('deduplicates repeated transcript segments and uses real timestamps in markdown exports', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async (): Promise<TranscriptExtractionResult> => ({
          status: 'success',
          reason: null,
          source: 'captions',
          transcriptText: 'Okay Welcome',
          transcriptLanguage: 'en',
          segments: [
            { startMs: 2000, text: 'Okay' },
            { startMs: 2000, text: 'Okay' },
            { startMs: 3000, text: 'Welcome' },
            { timestampText: '0:17', text: 'Next point' },
            { timestampText: '0:17', text: 'Next point' }
          ]
        }))
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: true,
        enableExportCopyTools: true,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const markdown = controller['buildTranscriptExport']('markdown');

    expect(markdown).toBe(
      [
        '- [00:02](https://www.youtube.com/watch?v=abc123&t=2s) Okay',
        '- [00:03](https://www.youtube.com/watch?v=abc123&t=3s) Welcome',
        '- [0:17](https://www.youtube.com/watch?v=abc123&t=17s) Next point'
      ].join('\n')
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
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    delete (window as typeof window & { ytInitialPlayerResponse?: unknown }).ytInitialPlayerResponse;

    await controller.sync();

    expect(controller['lastTranscriptResult']?.status).toBe('success');
  });

  it('prefers inline player response data when page globals are present but missing transcript signals', async () => {
    document.body.innerHTML = `
      <div id="movie_player" class="html5-video-player">
        <div class="ytp-chrome-controls">
          <div class="ytp-right-controls"></div>
        </div>
      </div>
      <script>
        window.ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://captions.example/from-inline","languageCode":"en"}]}}};
      </script>
    `;

    (window as typeof window & { ytInitialPlayerResponse?: unknown }).ytInitialPlayerResponse = {
      videoDetails: { title: 'Mock Video' }
    };

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async ({ pageData }: TranscriptExtractInput): Promise<TranscriptExtractionResult> => {
          const baseUrl = (pageData as {
            captions?: {
              playerCaptionsTracklistRenderer?: { captionTracks?: Array<{ baseUrl?: string }> };
            };
          }).captions?.playerCaptionsTracklistRenderer?.captionTracks?.[0]?.baseUrl;

          if (baseUrl) {
            return {
              status: 'success',
              reason: null,
              source: 'captions',
              transcriptText: baseUrl,
              transcriptLanguage: 'en',
              segments: [{ text: baseUrl }]
            };
          }

          return {
            status: 'missing',
            reason: 'no-captions',
            source: 'none',
            transcriptText: '',
            transcriptLanguage: 'en',
            segments: []
          };
        })
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude']
      }
    });

    await controller.sync();

    expect(controller['lastTranscriptResult']).toEqual(
      expect.objectContaining({
        status: 'success',
        transcriptText: 'https://captions.example/from-inline'
      })
    );
  });

  it('falls back gracefully when the extension context is invalidated during page-bridge access', async () => {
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

    delete (window as typeof window & { ytInitialPlayerResponse?: unknown }).ytInitialPlayerResponse;
    vi.stubGlobal('chrome', {
      runtime: {
        getURL: vi.fn(() => {
          throw new Error('Extension context invalidated.');
        })
      }
    });

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude']
      }
    });

    await expect(controller.sync()).resolves.toBeUndefined();
    expect(controller['lastTranscriptResult']?.status).toBe('success');
  });

  it('shows only the configured providers in the long-press menu', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'grok', 'kimi']
      }
    });

    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector('button') as HTMLButtonElement;
    const menuItems = Array.from(
      host?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.yt-summary-menu-item') ?? []
    );

    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 480));

    expect(menuItems.filter((item) => !item.hidden).map((item) => item.dataset.provider)).toEqual([
      'chatgpt',
      'grok',
      'kimi'
    ]);
    expect(
      menuItems
        .filter((item) => item.hidden)
        .every((item) => item.style.display === 'none' && item.getAttribute('aria-hidden') === 'true')
    ).toBe(true);
  });

  it('refreshes the long-press menu after settings change', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude']
      }
    });

    await controller.sync();
    controller.updateSettings({
      defaultProvider: 'grok',
      menuProviders: ['deepseek', 'grok', 'kimi']
    });
    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const button = host?.shadowRoot?.querySelector('button') as HTMLButtonElement;
    const menuItems = Array.from(
      host?.shadowRoot?.querySelectorAll<HTMLButtonElement>('.yt-summary-menu-item') ?? []
    );

    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 480));

    expect(menuItems.filter((item) => !item.hidden).map((item) => item.dataset.provider)).toEqual([
      'deepseek',
      'grok',
      'kimi'
    ]);
    expect(
      menuItems
        .filter((item) => item.hidden)
        .every((item) => item.style.display === 'none' && item.getAttribute('aria-hidden') === 'true')
    ).toBe(true);
  });

  it('reuses the long-press menu DOM across repeated syncs when settings are unchanged', async () => {
    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract: vi.fn(async () => successTranscript())
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude'],
        summaryStyle: 'concise',
        includeMetadata: true,
        preferredLanguage: 'English',
        customPromptInstructions: '',
        enableClickableTimestamps: false,
        enableExportCopyTools: true,
        enableQuickPromptPresets: true,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      }
    });

    await controller.sync();

    const host = document.querySelector('[data-yt-summary-host="true"]');
    const menu = host?.shadowRoot?.querySelector('.yt-summary-menu') as HTMLDivElement;
    const firstRenderNode = menu.firstElementChild;

    await controller.sync();

    expect(menu.firstElementChild).toBe(firstRenderNode);
  });

  it('retries transcript resolution after an early parse failure and recovers once the page is ready', async () => {
    vi.stubGlobal('chrome', undefined);
    try {
      const extract = vi
        .fn<() => Promise<TranscriptExtractionResult>>()
        .mockResolvedValueOnce({
          status: 'missing',
          reason: 'parse-failed',
          source: 'none',
          transcriptText: '',
          segments: []
        })
        .mockResolvedValueOnce(successTranscript());

      const controller = new YouTubePageController({
        document,
        window,
        transcriptExtractor: {
          extract
        },
        onSummarize: vi.fn(async () => undefined),
        settings: {
          defaultProvider: 'chatgpt',
          menuProviders: ['chatgpt', 'gemini', 'claude']
        }
      });

      await controller.sync();

      const button = document
        .querySelector('[data-yt-summary-host="true"]')
        ?.shadowRoot?.querySelector('button');

      expect(button?.getAttribute('data-state')).toBe('checking');

      await new Promise((resolve) => setTimeout(resolve, 320));

      expect(extract).toHaveBeenCalledTimes(2);
      expect(button?.getAttribute('data-state')).toBe('ready');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('uses the page-bridge transcript result when page data exposes transcript signals and the bridge succeeds', async () => {
    document.body.innerHTML = `
      <div id="movie_player" class="html5-video-player">
        <div class="ytp-chrome-controls">
          <div class="ytp-right-controls"></div>
        </div>
      </div>
      <script>
        window.ytInitialPlayerResponse = {
          "engagementPanels": [
            {
              "engagementPanelSectionListRenderer": {
                "targetId": "engagement-panel-searchable-transcript",
                "content": {
                  "continuationItemRenderer": {
                    "continuationEndpoint": {
                      "getTranscriptEndpoint": {
                        "params": "mock-transcript-params"
                      }
                    }
                  }
                }
              }
            }
          ]
        };
      </script>
    `;

    const extract = vi.fn(async (): Promise<TranscriptExtractionResult> => ({
      status: 'missing',
      reason: 'parse-failed',
      source: 'none',
      transcriptText: '',
      transcriptLanguage: 'en',
      segments: []
    }));

    const controller = new YouTubePageController({
      document,
      window,
      transcriptExtractor: {
        extract
      },
      onSummarize: vi.fn(async () => undefined),
      settings: {
        defaultProvider: 'chatgpt',
        menuProviders: ['chatgpt', 'gemini', 'claude']
      },
      readTranscriptFromBridge: vi.fn(async () => ({
        transcriptText: 'Bridge transcript text',
        segments: [{ text: 'Bridge transcript text', timestampText: '00:01' }]
      }))
    });

    await controller.sync();

    expect(extract).toHaveBeenCalledTimes(1);
    expect(controller['lastTranscriptResult']).toEqual(
      expect.objectContaining({
        status: 'success',
        transcriptText: 'Bridge transcript text',
        source: 'dom'
      })
    );
  });
});
