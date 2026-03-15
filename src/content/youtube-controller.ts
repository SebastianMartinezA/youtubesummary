import { ensureSummaryButton } from '@content/ui/button';
import { ensureShadowHost } from '@content/ui/shadow-root';
import { getUiStyles } from '@content/ui/styles';
import { ensureToast } from '@content/ui/toast';
import type { SummarizePayload } from '@shared/messages';
import type { ProviderId } from '@shared/types';
import type { TranscriptExtractionResult, TranscriptExtractorLike } from '@transcript/types';

interface ControllerSettings {
  allowFallbackWithoutTranscript: boolean;
  defaultProvider: ProviderId;
}

interface YouTubePageControllerOptions {
  document: Document;
  window: Window;
  transcriptExtractor: TranscriptExtractorLike;
  onSummarize(payload: SummarizePayload): Promise<void>;
  settings: ControllerSettings;
}

export class YouTubePageController {
  private readonly document: Document;
  private readonly window: Window;
  private readonly transcriptExtractor: TranscriptExtractorLike;
  private readonly onSummarize: (payload: SummarizePayload) => Promise<void>;
  private settings: ControllerSettings;
  private lastTranscriptResult: TranscriptExtractionResult | null = null;
  private transcriptRetryTimer: number | null = null;
  private transcriptRetryAttempt = 0;
  private transcriptRetryUrl = '';
  private transcriptRetryExhaustedUrl = '';
  private activeShadowHost: HTMLElement | null = null;
  private documentPointerHandlerBound = false;
  private syncInProgress = false;
  private syncQueued = false;
  private suppressNextButtonClick = false;

  constructor(options: YouTubePageControllerOptions) {
    this.document = options.document;
    this.window = options.window;
    this.transcriptExtractor = options.transcriptExtractor;
    this.onSummarize = options.onSummarize;
    this.settings = options.settings;
  }

  async sync() {
    if (this.syncInProgress) {
      this.syncQueued = true;
      return;
    }

    this.syncInProgress = true;

    try {
    const player = this.findPlayer();
    const controls = this.findControlsContainer();
    const currentUrl = this.window.location.href;
    if (!this.isWatchPage() || !player) {
      this.resetTranscriptRetryState();
      this.removeHost();
      return;
    }

    if (this.transcriptRetryUrl && this.transcriptRetryUrl !== currentUrl) {
      this.resetTranscriptRetryState();
    }
    this.transcriptRetryUrl = currentUrl;

    if (!controls) {
      this.scheduleTranscriptRetry();
      return;
    }

    this.removeLegacyHosts(player, controls);
    const { host, root } = ensureShadowHost(this.document, controls, this.findSettingsButton(controls));
    this.activeShadowHost = host;
    this.installStyles(root);
    const { container, button, menu, providerButtons } = ensureSummaryButton(root);
    const toast = ensureToast(root, container);

    if (!button.dataset.visible) {
      button.dataset.visible = 'false';
      player.addEventListener('mouseenter', () => {
        button.dataset.visible = 'true';
      });
      player.addEventListener('mouseleave', () => {
        button.dataset.visible = 'false';
      });
    }

    const pageData = await this.readPageData();
    this.lastTranscriptResult = await this.transcriptExtractor.extract({
      pageData,
      document: this.document,
      title: this.getTitle(),
      channelName: this.getChannelName(),
      url: this.window.location.href
    });

    if (this.lastTranscriptResult.status === 'missing') {
      const bridgedTranscript = await readTranscriptFromPageBridge(this.document);
      if (bridgedTranscript && bridgedTranscript.segments.length > 0) {
        this.lastTranscriptResult = {
          status: 'success',
          reason: null,
          source: 'dom',
          transcriptText: bridgedTranscript.transcriptText,
          ...(this.lastTranscriptResult.transcriptLanguage
            ? { transcriptLanguage: this.lastTranscriptResult.transcriptLanguage }
            : {}),
          segments: bridgedTranscript.segments
        };
      }
    }

    const canUseFallback =
      this.lastTranscriptResult.status === 'success' || this.settings.allowFallbackWithoutTranscript;

    if (this.lastTranscriptResult.status === 'success') {
      this.resetTranscriptRetryState();
      button.disabled = false;
      button.title = 'Summarize Video (hold to choose provider)';
    } else if (this.settings.allowFallbackWithoutTranscript) {
      this.resetTranscriptRetryState();
      button.disabled = false;
      button.title = 'Summarize from video context (hold to choose provider)';
    } else if (this.shouldRetryTranscriptLookup(pageData)) {
      this.scheduleTranscriptRetry();
      button.disabled = true;
      button.title = 'Checking transcript...';
    } else {
      if (this.transcriptRetryAttempt >= 8) {
        this.transcriptRetryExhaustedUrl = currentUrl;
      }
      this.cancelTranscriptRetryTimer();
      button.disabled = !canUseFallback;
      button.title = 'Transcript unavailable for this video';
    }

    if (!button.dataset.boundActions) {
      let longPressTimer: number | null = null;

      const closeMenu = () => {
        menu.dataset.open = 'false';
      };

      const openMenu = () => {
        if (button.disabled) {
          return;
        }

        for (const [providerId, providerButton] of Object.entries(providerButtons)) {
          providerButton.dataset.selected = String(providerId === this.settings.defaultProvider);
        }
        menu.dataset.open = 'true';
      };

      const summarizeWithProvider = (provider: ProviderId) => {
        if (button.disabled) {
          toast.show(
            button.title === 'Checking transcript...' ? 'Checking transcript...' : 'Transcript unavailable'
          );
          return;
        }

        const transcriptText = this.lastTranscriptResult?.transcriptText ?? '';
        const transcriptWasFallback = this.lastTranscriptResult?.status !== 'success';

        void this.onSummarize({
          provider,
          title: this.getTitle(),
          channelName: this.getChannelName(),
          url: this.window.location.href,
          ...(this.lastTranscriptResult?.transcriptLanguage
            ? { transcriptLanguage: this.lastTranscriptResult.transcriptLanguage }
            : {}),
          transcriptText,
          transcriptWasFallback
        });
      };

      const clearLongPress = () => {
        if (longPressTimer !== null) {
          this.window.clearTimeout(longPressTimer);
          longPressTimer = null;
        }
      };

      button.addEventListener('pointerdown', () => {
        if (button.disabled) {
          return;
        }

        clearLongPress();
        longPressTimer = this.window.setTimeout(() => {
          this.suppressNextButtonClick = true;
          openMenu();
          longPressTimer = null;
        }, 450);
      });

      button.addEventListener('pointerup', clearLongPress);
      button.addEventListener('pointercancel', clearLongPress);
      button.addEventListener('pointerleave', clearLongPress);

      button.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.suppressNextButtonClick = true;
        openMenu();
      });

      button.addEventListener('click', (event) => {
        if (this.suppressNextButtonClick) {
          this.suppressNextButtonClick = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }

        closeMenu();
        summarizeWithProvider(this.settings.defaultProvider);
      });

      for (const [providerId, providerButton] of Object.entries(providerButtons) as Array<
        [ProviderId, HTMLButtonElement]
      >) {
        providerButton.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          this.suppressNextButtonClick = false;
          closeMenu();
          summarizeWithProvider(providerId);
        });
      }

      if (!this.documentPointerHandlerBound) {
        this.document.addEventListener('pointerdown', (event) => {
          const target = event.target as Node | null;
          if (target && this.activeShadowHost && !this.activeShadowHost.contains(target)) {
            const currentMenu = this.activeShadowHost.shadowRoot?.querySelector<HTMLElement>('.yt-summary-menu');
            if (currentMenu) {
              currentMenu.dataset.open = 'false';
            }
            this.suppressNextButtonClick = false;
          }
        });
        this.documentPointerHandlerBound = true;
      }

      button.dataset.boundActions = 'true';
    }
    } finally {
      this.syncInProgress = false;
      if (this.syncQueued) {
        this.syncQueued = false;
        void this.sync();
      }
    }
  }

  private async readPageData(): Promise<unknown> {
    const pageWindow = this.window as typeof window & {
      ytInitialPlayerResponse?: unknown;
      __INITIAL_PLAYER_RESPONSE__?: unknown;
    };

    const directValue = pageWindow.ytInitialPlayerResponse ?? pageWindow.__INITIAL_PLAYER_RESPONSE__;
    if (directValue) {
      return directValue;
    }

    const bridgedValue = await readPlayerResponseFromPageBridge(this.document);
    if (bridgedValue) {
      return bridgedValue;
    }

    return readPlayerResponseFromInlineScripts(this.document) ?? {};
  }

  private installStyles(root: ShadowRoot) {
    if (root.querySelector('style[data-yt-summary-style="true"]')) {
      return;
    }

    const style = this.document.createElement('style');
    style.dataset.ytSummaryStyle = 'true';
    style.textContent = getUiStyles();
    root.append(style);
  }

  private isWatchPage(): boolean {
    return this.window.location.pathname === '/watch' && this.window.location.search.includes('v=');
  }

  private findPlayer(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>('#movie_player, .html5-video-player');
  }

  private findControlsContainer(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>('#movie_player .ytp-right-controls, .html5-video-player .ytp-right-controls');
  }

  private findSettingsButton(controls: HTMLElement): Element | null {
    return controls.querySelector('.ytp-settings-button');
  }

  private removeHost() {
    this.document.querySelector('[data-yt-summary-host="true"]')?.remove();
    this.activeShadowHost = null;
  }

  private removeLegacyHosts(player: HTMLElement, controls: HTMLElement) {
    for (const host of player.querySelectorAll<HTMLElement>('[data-yt-summary-host="true"]')) {
      if (host.parentElement !== controls) {
        host.remove();
      }
    }
  }

  private getTitle(): string {
    return (
      this.document.querySelector('meta[property="og:title"]')?.getAttribute('content') ??
      this.document.querySelector('h1 yt-formatted-string')?.textContent?.trim() ??
      this.document.title.replace(/\s*-\s*YouTube$/, '')
    );
  }

  private getChannelName(): string {
    return (
      this.document.querySelector('#channel-name a, ytd-channel-name a')?.textContent?.trim() ?? ''
    );
  }

  private shouldRetryTranscriptLookup(pageData: unknown): boolean {
    if (!this.isWatchPage()) {
      return false;
    }

    if (this.transcriptRetryExhaustedUrl === this.window.location.href) {
      return false;
    }

    const pageDataLooksEmpty =
      !pageData || (typeof pageData === 'object' && Object.keys(pageData as object).length === 0);

    return this.transcriptRetryAttempt < 8 && pageDataLooksEmpty;
  }

  private scheduleTranscriptRetry() {
    if (this.transcriptRetryTimer !== null) {
      return;
    }

    const delayMs = Math.min(250 * 2 ** this.transcriptRetryAttempt, 2200);
    this.transcriptRetryAttempt += 1;
    this.transcriptRetryTimer = this.window.setTimeout(() => {
      this.transcriptRetryTimer = null;
      void this.sync();
    }, delayMs);
  }

  private cancelTranscriptRetryTimer() {
    if (this.transcriptRetryTimer !== null) {
      this.window.clearTimeout(this.transcriptRetryTimer);
      this.transcriptRetryTimer = null;
    }
  }

  private resetTranscriptRetryState() {
    this.cancelTranscriptRetryTimer();
    this.transcriptRetryAttempt = 0;
    this.transcriptRetryUrl = this.window.location.href;
    this.transcriptRetryExhaustedUrl = '';
  }
}

function readPlayerResponseFromInlineScripts(document: Document): unknown {
  const scriptContents = Array.from(document.scripts)
    .map((script) => script.textContent ?? '')
    .filter((content) => content.includes('ytInitialPlayerResponse'));

  for (const content of scriptContents) {
    const parsed = extractAssignedObject(content, 'ytInitialPlayerResponse');
    if (parsed) {
      return parsed;
    }
  }

  return null;
}

function extractAssignedObject(content: string, variableName: string): unknown {
  const assignmentPattern = new RegExp(`(?:window\\.)?${escapeForRegExp(variableName)}\\s*=\\s*`);
  const match = assignmentPattern.exec(content);
  if (!match) {
    return null;
  }

  const objectStart = content.indexOf('{', match.index + match[0].length);
  if (objectStart === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let stringQuote = '';
  let escaped = false;

  for (let index = objectStart; index < content.length; index += 1) {
    const character = content[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (character === '\\') {
      escaped = true;
      continue;
    }

    if (inString) {
      if (character === stringQuote) {
        inString = false;
      }
      continue;
    }

    if (character === '"' || character === "'") {
      inString = true;
      stringQuote = character;
      continue;
    }

    if (character === '{') {
      depth += 1;
      continue;
    }

    if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        const objectLiteral = content.slice(objectStart, index + 1);
        try {
          return JSON.parse(objectLiteral);
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function escapeForRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function readPlayerResponseFromPageBridge(document: Document): Promise<unknown> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.getURL) {
    return null;
  }

  await ensurePageBridgeInjected(document);

  return new Promise((resolve) => {
    const requestId = `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const responseEventName = 'yt-summary:page-data-response';
    const requestEventName = 'yt-summary:page-data-request';

    const timeoutId = window.setTimeout(() => {
      document.removeEventListener(responseEventName, onResponse as EventListener);
      resolve(null);
    }, 500);

    const onResponse = (event: Event) => {
      const customEvent = event as CustomEvent<{ requestId?: string; payload?: string }>;
      if (customEvent.detail?.requestId !== requestId) {
        return;
      }

      window.clearTimeout(timeoutId);
      document.removeEventListener(responseEventName, onResponse as EventListener);

      if (!customEvent.detail?.payload) {
        resolve(null);
        return;
      }

      try {
        resolve(JSON.parse(customEvent.detail.payload));
      } catch {
        resolve(null);
      }
    };

    document.addEventListener(responseEventName, onResponse as EventListener);
    document.dispatchEvent(
      new CustomEvent(requestEventName, {
        detail: { requestId }
      })
    );
  });
}

type BridgedTranscript = {
  transcriptText: string;
  segments: Array<{
    text: string;
    timestampText?: string;
  }>;
} | null;

async function readTranscriptFromPageBridge(document: Document): Promise<BridgedTranscript> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.getURL) {
    return null;
  }

  await ensurePageBridgeInjected(document);

  return new Promise((resolve) => {
    const requestId = `transcript-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const responseEventName = 'yt-summary:transcript-response';
    const requestEventName = 'yt-summary:transcript-request';

    const timeoutId = window.setTimeout(() => {
      document.removeEventListener(responseEventName, onResponse as EventListener);
      resolve(null);
    }, 3800);

    const onResponse = (event: Event) => {
      const customEvent = event as CustomEvent<{ requestId?: string; payload?: string }>;
      if (customEvent.detail?.requestId !== requestId) {
        return;
      }

      window.clearTimeout(timeoutId);
      document.removeEventListener(responseEventName, onResponse as EventListener);

      if (!customEvent.detail?.payload) {
        resolve(null);
        return;
      }

      try {
        resolve(JSON.parse(customEvent.detail.payload) as BridgedTranscript);
      } catch {
        resolve(null);
      }
    };

    document.addEventListener(responseEventName, onResponse as EventListener);
    document.dispatchEvent(
      new CustomEvent(requestEventName, {
        detail: { requestId }
      })
    );
  });
}

let pageBridgePromise: Promise<void> | null = null;

function ensurePageBridgeInjected(document: Document): Promise<void> {
  if (document.querySelector('script[data-yt-summary-page-bridge="true"]')) {
    return pageBridgePromise ?? Promise.resolve();
  }

  pageBridgePromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.dataset.ytSummaryPageBridge = 'true';
    script.src = chrome.runtime.getURL('content/page-bridge.js');
    script.onload = () => {
      script.remove();
      resolve();
    };
    script.onerror = () => {
      script.remove();
      resolve();
    };
    (document.head ?? document.documentElement).append(script);
  });

  return pageBridgePromise;
}
