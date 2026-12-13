import { ensureSummaryButton } from '@content/ui/button';
import { ensureShadowHost } from '@content/ui/shadow-root';
import { getUiStyles } from '@content/ui/styles';
import { ensureToast } from '@content/ui/toast';
import { buildPromptForProvider } from '@prompt/builder';
import { getSummaryUiStrings, getTranscriptUnavailableMessage } from '@shared/i18n';
import { PROVIDER_IDS, PROVIDER_LABELS } from '@shared/providers';
import type { SummarizePayload } from '@shared/messages';
import type { ExtensionSettings, ProviderId, SummaryStyle } from '@shared/types';
import type { TranscriptExtractionResult, TranscriptExtractorLike } from '@transcript/types';

type ControllerSettings = Pick<
  ExtensionSettings,
  | 'defaultProvider'
  | 'menuProviders'
  | 'summaryStyle'
  | 'includeMetadata'
  | 'preferredLanguage'
  | 'customPromptInstructions'
  | 'enableClickableTimestamps'
  | 'enableExportCopyTools'
  | 'enableQuickPromptPresets'
  | 'enableKeyboardShortcut'
  | 'enableCopyOnlyAction'
>;

interface YouTubePageControllerOptions {
  document: Document;
  window: Window;
  transcriptExtractor: TranscriptExtractorLike;
  onSummarize(payload: SummarizePayload): Promise<void>;
  settings: Partial<ControllerSettings>;
  readTranscriptFromBridge?: (
    document: Document,
    options?: { language?: string }
  ) => Promise<BridgedTranscript>;
}

interface SyncOptions {
  forceDataRefresh?: boolean;
}

const DEFAULT_CONTROLLER_SETTINGS: ControllerSettings = {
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
};

const QUICK_PRESET_ITEMS: Array<{ id: SummaryStyle; label: string }> = [
  { id: 'super_concise', label: 'Super concise' },
  { id: 'concise', label: 'Concise' },
  { id: 'bullets', label: 'Bullets' },
  { id: 'detailed', label: 'Detailed' }
];

const TOOL_ITEMS = [
  { id: 'copy_prompt', label: 'Copy prompt' },
  { id: 'copy_transcript', label: 'Copy transcript' },
  { id: 'export_markdown', label: 'Export Markdown' },
  { id: 'export_text', label: 'Export text' }
] as const;

type ToolItemId = (typeof TOOL_ITEMS)[number]['id'];

export class YouTubePageController {
  private readonly document: Document;
  private readonly window: Window;
  private readonly transcriptExtractor: TranscriptExtractorLike;
  private readonly onSummarize: (payload: SummarizePayload) => Promise<void>;
  private readonly readTranscriptFromBridge: (
    document: Document,
    options?: { language?: string }
  ) => Promise<BridgedTranscript>;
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
  private queuedSyncOptions: SyncOptions = {};
  private suppressNextButtonClick = false;
  private activeMenuProvider: ProviderId;
  private readonly uiStrings: ReturnType<typeof getSummaryUiStrings>;
  private activeVideoKey = '';
  private cachedPageData: unknown = {};
  private cachedPageDataReady = false;
  private cachedTranscriptResult: TranscriptExtractionResult | null = null;
  private cachedVideoTitle = '';
  private cachedChannelName = '';
  private cachedVideoMetadataKey = '';
  private cachedLocationHref = '';
  private cachedLocationPathname = '';
  private cachedLocationSearch = '';
  private cachedLocationVideoKey = '';

  constructor(options: YouTubePageControllerOptions) {
    this.document = options.document;
    this.window = options.window;
    this.transcriptExtractor = options.transcriptExtractor;
    this.onSummarize = options.onSummarize;
    this.readTranscriptFromBridge = options.readTranscriptFromBridge ?? readTranscriptFromPageBridge;
    this.settings = { ...DEFAULT_CONTROLLER_SETTINGS, ...options.settings };
    this.activeMenuProvider = this.settings.defaultProvider;
    this.uiStrings = getSummaryUiStrings(options.window.navigator.language);
  }

  updateSettings(settings: Partial<ControllerSettings>) {
    const previousDefaultProvider = this.settings.defaultProvider;
    this.settings = { ...this.settings, ...settings };

    if (!PROVIDER_IDS.includes(this.activeMenuProvider)) {
      this.activeMenuProvider = this.settings.defaultProvider;
      return;
    }

    if (this.settings.enableQuickPromptPresets && !this.settings.menuProviders.includes(this.activeMenuProvider)) {
      this.activeMenuProvider = this.resolveMenuProvider();
      return;
    }

    if (this.activeMenuProvider === previousDefaultProvider && this.settings.defaultProvider !== previousDefaultProvider) {
      this.activeMenuProvider = this.settings.defaultProvider;
    }
  }

  async sync(options: SyncOptions = {}) {
    if (this.syncInProgress) {
      this.queuedSyncOptions.forceDataRefresh =
        Boolean(this.queuedSyncOptions.forceDataRefresh) || Boolean(options.forceDataRefresh);
      this.syncQueued = true;
      return;
    }

    this.syncInProgress = true;

    try {
      const player = this.findPlayer();
      const controls = this.findControlsContainer();
      const currentUrl = this.window.location.href;
      const videoKey = this.getVideoKey();
      if (!this.isWatchPage()) {
        this.resetTranscriptRetryState();
        this.resetVideoCache();
        this.removeHost();
        return;
      }

      if (this.activeVideoKey && this.activeVideoKey !== videoKey) {
        this.resetTranscriptRetryState();
        this.resetResolvedDataCache();
      }
      this.activeVideoKey = videoKey;

      if (!player) {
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
      const { container, button, menu } = ensureSummaryButton(root, this.uiStrings);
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

      const shouldRefreshResolvedData =
        Boolean(options.forceDataRefresh) || !this.cachedPageDataReady || this.cachedTranscriptResult === null;
      const pageData = shouldRefreshResolvedData ? await this.readPageData(true) : this.cachedPageData;
      const transcriptResult = (
        shouldRefreshResolvedData
          ? await this.resolveTranscriptResult(pageData, true)
          : this.cachedTranscriptResult
      ) as TranscriptExtractionResult;
      this.lastTranscriptResult = transcriptResult;

      if (transcriptResult.status === 'success') {
        this.resetTranscriptRetryState();
        button.disabled = false;
        button.dataset.state = 'ready';
        button.title = this.settings.enableCopyOnlyAction
          ? 'Copy transcript (hold for more actions)'
          : this.uiStrings.summarizeVideoHold;
      } else if (this.shouldRetryTranscriptLookup(pageData, transcriptResult)) {
        this.scheduleTranscriptRetry();
        button.disabled = true;
        button.dataset.state = 'checking';
        button.title = this.uiStrings.checkingTranscript;
      } else {
        if (this.transcriptRetryAttempt >= 8) {
          this.transcriptRetryExhaustedUrl = currentUrl;
        }
        this.cancelTranscriptRetryTimer();
        button.disabled = false;
        button.dataset.state = 'unavailable';
        button.title = getTranscriptUnavailableMessage(this.window.navigator.language, transcriptResult.reason);
      }

      this.renderMenu(menu);

      if (!button.dataset.boundActions) {
        let longPressTimer: number | null = null;

        const closeMenu = () => {
          menu.dataset.open = 'false';
        };

        const openMenu = () => {
          if (button.disabled || button.dataset.state === 'unavailable') {
            toast.show(button.title);
            return;
          }

          this.renderMenu(menu);
          menu.dataset.open = 'true';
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
          void this.runPrimaryAction(toast);
        });

        menu.addEventListener('click', (event) => {
          const providerChip = (event.target as HTMLElement | null)?.closest<HTMLElement>('.yt-summary-provider-chip');
          if (providerChip) {
            event.preventDefault();
            event.stopPropagation();
            const providerId = providerChip.dataset.providerId as ProviderId | undefined;
            if (providerId && PROVIDER_IDS.includes(providerId)) {
              this.activeMenuProvider = providerId;
              this.renderMenu(menu);
              menu.dataset.open = 'true';
            }
            return;
          }

          const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('.yt-summary-menu-item');
          if (!target) {
            return;
          }

          event.preventDefault();
          event.stopPropagation();
          this.suppressNextButtonClick = false;
          closeMenu();
          void this.handleMenuAction(target, toast);
        });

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
        const queuedOptions = this.queuedSyncOptions;
        this.syncQueued = false;
        this.queuedSyncOptions = {};
        void this.sync(queuedOptions);
      }
    }
  }

  async triggerPrimaryAction() {
    const host = this.activeShadowHost;
    const toast = host?.shadowRoot ? ensureToast(host.shadowRoot, host.shadowRoot.querySelector('.yt-summary-root') as HTMLDivElement) : null;
    await this.runPrimaryAction(toast ?? undefined);
  }

  private async runPrimaryAction(toast?: { show(message: string): void }) {
    if (!this.canActOnTranscript()) {
      toast?.show(
        this.activeShadowHost?.shadowRoot?.querySelector('.yt-summary-button')?.getAttribute('title') ??
          this.uiStrings.transcriptUnavailable
      );
      return;
    }

    if (this.settings.enableCopyOnlyAction) {
      const copied = await this.copyToClipboard(this.lastTranscriptResult?.transcriptText ?? '');
      toast?.show(copied ? 'Transcript copied' : 'Could not copy transcript');
      return;
    }

    await this.summarizeWithProvider(this.resolvePrimaryProvider(), undefined, toast);
  }

  private renderMenu(menu: HTMLDivElement) {
    const renderKey = this.getMenuRenderKey();
    if (menu.dataset.renderKey === renderKey) {
      return;
    }

    menu.dataset.renderKey = renderKey;
    menu.replaceChildren();

    if (this.settings.enableQuickPromptPresets) {
      this.appendProviderSelectorSection(menu);
      this.appendMenuSection(
        menu,
        'Quick presets',
        QUICK_PRESET_ITEMS.map((item) =>
          this.createMenuItem('preset', item.id, item.label, item.id === this.settings.summaryStyle)
        )
      );
    } else {
      this.appendMenuSection(
        menu,
        'Providers',
        this.settings.menuProviders.map((providerId) =>
          this.createMenuItem('provider', providerId, PROVIDER_LABELS[providerId], providerId === this.resolvePrimaryProvider())
        )
      );
    }

    if (this.settings.enableExportCopyTools) {
      this.appendMenuSection(
        menu,
        'Tools',
        TOOL_ITEMS.map((item) => this.createMenuItem('tool', item.id, item.label))
      );
    }
  }

  private appendMenuSection(menu: HTMLDivElement, title: string, items: HTMLButtonElement[]) {
    if (items.length === 0) {
      return;
    }

    if (menu.childElementCount > 0) {
      const divider = this.document.createElement('div');
      divider.className = 'yt-summary-menu-divider';
      menu.append(divider);
    }

    const heading = this.document.createElement('div');
    heading.className = 'yt-summary-menu-heading';
    heading.textContent = title;
    menu.append(heading);
    menu.append(...items);
  }

  private appendProviderSelectorSection(menu: HTMLDivElement) {
    if (this.settings.menuProviders.length === 0) {
      return;
    }

    const heading = this.document.createElement('div');
    heading.className = 'yt-summary-menu-heading';
    heading.textContent = 'Provider';
    menu.append(heading);

    const selector = this.document.createElement('div');
    selector.className = 'yt-summary-provider-selector';
    selector.setAttribute('role', 'toolbar');
    selector.setAttribute('aria-label', 'Choose provider');

    const activeProvider = this.resolveMenuProvider();
    for (const providerId of this.settings.menuProviders) {
      const chip = this.document.createElement('button');
      chip.type = 'button';
      chip.className = 'yt-summary-provider-chip';
      chip.dataset.providerId = providerId;
      chip.dataset.selected = String(providerId === activeProvider);
      chip.setAttribute('aria-pressed', String(providerId === activeProvider));
      chip.textContent = PROVIDER_LABELS[providerId];
      selector.append(chip);
    }

    menu.append(selector);
  }

  private createMenuItem(kind: 'provider' | 'preset' | 'tool', id: string, label: string, selected = false) {
    const button = this.document.createElement('button');
    button.type = 'button';
    button.className = 'yt-summary-menu-item';
    button.dataset.menuKind = kind;
    button.dataset.menuId = id;
    if (kind === 'provider') {
      button.dataset.provider = id;
    }
    button.dataset.selected = String(selected);
    button.setAttribute('role', 'menuitem');
    button.textContent = label;
    return button;
  }

  private getMenuRenderKey() {
    return [
      this.settings.defaultProvider,
      this.resolvePrimaryProvider(),
      this.resolveMenuProvider(),
      this.settings.summaryStyle,
      this.settings.enableQuickPromptPresets ? 'presets-on' : 'presets-off',
      this.settings.enableExportCopyTools ? 'tools-on' : 'tools-off',
      this.settings.menuProviders.join(',')
    ].join('|');
  }


  private async handleMenuAction(target: HTMLElement, toast: { show(message: string): void }) {
    if (!this.canActOnTranscript()) {
      toast.show(this.uiStrings.transcriptUnavailable);
      return;
    }

    const kind = target.dataset.menuKind;
    const id = target.dataset.menuId;
    if (!kind || !id) {
      return;
    }

    if (kind === 'provider' && PROVIDER_IDS.includes(id as ProviderId)) {
      await this.summarizeWithProvider(id as ProviderId, undefined, toast);
      return;
    }

    if (kind === 'preset') {
      await this.summarizeWithProvider(this.resolveMenuProvider(), id as SummaryStyle, toast);
      return;
    }

    if (kind === 'tool') {
      await this.runToolAction(id as ToolItemId, toast);
    }
  }

  private canActOnTranscript() {
    return this.lastTranscriptResult?.status === 'success' && Boolean(this.lastTranscriptResult.transcriptText.trim());
  }

  private async summarizeWithProvider(
    provider: ProviderId,
    summaryStyleOverride?: SummaryStyle,
    toast?: { show(message: string): void }
  ) {
    if (!this.canActOnTranscript()) {
      return;
    }

    this.activeMenuProvider = provider;

    const transcriptText = this.lastTranscriptResult?.transcriptText ?? '';
    const transcriptWasFallback = false;

    try {
      await this.onSummarize({
        provider,
        title: this.getTitle(),
        channelName: this.getChannelName(),
        url: this.window.location.href,
        ...(this.lastTranscriptResult?.transcriptLanguage
          ? { transcriptLanguage: this.lastTranscriptResult.transcriptLanguage }
          : {}),
        ...(summaryStyleOverride ? { summaryStyleOverride } : {}),
        transcriptText,
        transcriptWasFallback
      });
    } catch (error) {
      toast?.show(getSummarizeFailureMessage(error));
    }
  }

  private async runToolAction(toolId: ToolItemId, toast: { show(message: string): void }) {
    switch (toolId) {
      case 'copy_prompt': {
        const copied = await this.copyToClipboard(this.buildPromptForCurrentState());
        toast.show(copied ? 'Prompt copied' : 'Could not copy prompt');
        return;
      }
      case 'copy_transcript': {
        const copied = await this.copyToClipboard(this.buildTranscriptExport('text'));
        toast.show(copied ? 'Transcript copied' : 'Could not copy transcript');
        return;
      }
      case 'export_markdown': {
        this.downloadFile(this.buildExportFilename('md'), this.buildTranscriptExport('markdown'), 'text/markdown');
        toast.show('Markdown exported');
        return;
      }
      case 'export_text': {
        this.downloadFile(this.buildExportFilename('txt'), this.buildTranscriptExport('text'), 'text/plain');
        toast.show('Text exported');
        return;
      }
    }
  }

  private buildPromptForCurrentState(summaryStyleOverride?: SummaryStyle) {
    const context = {
      title: this.getTitle(),
      channelName: this.getChannelName(),
      url: this.window.location.href,
      transcriptLanguage: this.lastTranscriptResult?.transcriptLanguage,
      transcriptText: this.lastTranscriptResult?.transcriptText ?? '',
      transcriptWasFallback: false
    };

    const settings: ExtensionSettings = {
      defaultProvider: this.resolvePrimaryProvider(),
      autoSubmit: true,
      summaryStyle: summaryStyleOverride ?? this.settings.summaryStyle,
      optionsTheme: 'system',
      includeMetadata: this.settings.includeMetadata,
      preferredLanguage: this.settings.preferredLanguage,
      customPromptInstructions: this.settings.customPromptInstructions,
      menuProviders: this.settings.menuProviders,
      reuseProviderTab: false,
      enableClickableTimestamps: this.settings.enableClickableTimestamps,
      enableExportCopyTools: this.settings.enableExportCopyTools,
      enableQuickPromptPresets: this.settings.enableQuickPromptPresets,
      enableKeyboardShortcut: this.settings.enableKeyboardShortcut,
      enableCopyOnlyAction: this.settings.enableCopyOnlyAction,
      devLogging: false
    };

    return buildPromptForProvider(context, settings, this.resolvePrimaryProvider());
  }

  private resolvePrimaryProvider() {
    return PROVIDER_IDS.includes(this.activeMenuProvider) ? this.activeMenuProvider : this.settings.defaultProvider;
  }

  private resolveMenuProvider() {
    if (this.settings.menuProviders.includes(this.activeMenuProvider)) {
      return this.activeMenuProvider;
    }

    if (this.settings.menuProviders.includes(this.settings.defaultProvider)) {
      return this.settings.defaultProvider;
    }

    return this.settings.menuProviders[0] ?? this.settings.defaultProvider;
  }

  private buildTranscriptExport(format: 'text' | 'markdown') {
    const segments = normalizeExportSegments(this.lastTranscriptResult?.segments ?? []);
    if (segments.length === 0) {
      return this.lastTranscriptResult?.transcriptText ?? '';
    }

    if (format === 'markdown') {
      return segments
        .map((segment) => {
          const label = segment.timestampText ?? formatTimestamp(segment.startMs ?? 0);
          const line = segment.text.trim();
          if (!line) {
            return null;
          }

          if (this.settings.enableClickableTimestamps) {
            return `- [${label}](${buildTimestampUrl(this.window.location.href, segment.startMs ?? 0)}) ${line}`;
          }

          return `- ${label} ${line}`;
        })
        .filter(Boolean)
        .join('\n');
    }

    return segments
      .map((segment) => {
        const label = segment.timestampText ?? formatTimestamp(segment.startMs ?? 0);
        const line = segment.text.trim();
        return line ? `${label} ${line}` : null;
      })
      .filter(Boolean)
      .join('\n');
  }

  private buildExportFilename(extension: 'md' | 'txt') {
    const baseName = this.getTitle()
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'youtube-summary';
    return `${baseName}.${extension}`;
  }

  private async copyToClipboard(text: string) {
    if (!text.trim() || !this.window.navigator.clipboard?.writeText) {
      return false;
    }

    try {
      await this.window.navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  private downloadFile(filename: string, content: string, mimeType: string) {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const objectUrl = globalThis.URL.createObjectURL(blob);
    const anchor = this.document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    this.window.setTimeout(() => globalThis.URL.revokeObjectURL(objectUrl), 0);
  }

  private async readPageData(forceRefresh = false): Promise<unknown> {
    if (this.cachedPageDataReady && !forceRefresh) {
      return this.cachedPageData;
    }

    const pageWindow = this.window as typeof window & {
      ytInitialPlayerResponse?: unknown;
      __INITIAL_PLAYER_RESPONSE__?: unknown;
    };

    const directValue = pageWindow.ytInitialPlayerResponse ?? pageWindow.__INITIAL_PLAYER_RESPONSE__;
    if (hasTranscriptSignals(directValue)) {
      this.cachedPageData = directValue;
      this.cachedPageDataReady = true;
      return this.cachedPageData;
    }

    const bridgedValue = await readPlayerResponseFromPageBridge(this.document);
    if (hasTranscriptSignals(bridgedValue)) {
      this.cachedPageData = bridgedValue;
      this.cachedPageDataReady = true;
      return this.cachedPageData;
    }

    const inlineValue = readPlayerResponseFromInlineScripts(this.document);

    this.cachedPageData = selectBestPlayerResponse([directValue, bridgedValue, inlineValue]) ?? {};
    this.cachedPageDataReady = true;
    return this.cachedPageData;
  }

  private async resolveTranscriptResult(pageData: unknown, forceRefresh = false): Promise<TranscriptExtractionResult> {
    if (this.cachedTranscriptResult && !forceRefresh) {
      return this.cachedTranscriptResult;
    }

    const extractPromise = this.transcriptExtractor.extract({
      pageData,
      document: this.document,
      title: this.getTitle(),
      channelName: this.getChannelName(),
      url: this.window.location.href
    });

    const bridgePromise = this.readTranscriptFromBridge(this.document, {
      language: this.settings.preferredLanguage
    });
    const fastSuccess = await Promise.race([
      bridgePromise.then((bridgeTranscript) =>
        bridgeTranscript && bridgeTranscript.segments.length > 0
          ? ({
              kind: 'bridge',
              value: bridgeTranscript
            } as const)
          : neverResolvingPromise()
      ),
      extractPromise.then((result) =>
        result.status === 'success'
          ? ({
              kind: 'extract',
              value: result
            } as const)
          : neverResolvingPromise()
      ),
      sleep(1400).then(() => null)
    ]);

    if (fastSuccess?.kind === 'bridge') {
      this.cachedTranscriptResult = {
        status: 'success',
        reason: null,
        source: 'dom',
        transcriptText: fastSuccess.value.transcriptText,
        segments: fastSuccess.value.segments
      };
      return this.cachedTranscriptResult;
    }

    if (fastSuccess?.kind === 'extract') {
      this.cachedTranscriptResult = fastSuccess.value;
      return fastSuccess.value;
    }

    const [extractResult, bridgeTranscript] = await Promise.all([extractPromise, bridgePromise]);
    if (bridgeTranscript && bridgeTranscript.segments.length > 0) {
      this.cachedTranscriptResult = {
        status: 'success',
        reason: null,
        source: 'dom',
        transcriptText: bridgeTranscript.transcriptText,
        ...(extractResult.transcriptLanguage
          ? { transcriptLanguage: extractResult.transcriptLanguage }
          : {}),
        segments: bridgeTranscript.segments
      };
      return this.cachedTranscriptResult;
    }

    this.cachedTranscriptResult = extractResult;
    return extractResult;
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
    const locationState = this.readLocationState();
    return locationState.pathname === '/watch' && locationState.search.includes('v=');
  }

  private getVideoKey() {
    return this.readLocationState().videoKey;
  }

  private findPlayer(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>('#movie_player, .html5-video-player');
  }

  private findControlsContainer(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>(
      '#movie_player .ytp-right-controls, .html5-video-player .ytp-right-controls'
    );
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
    return this.readVideoMetadata().title;
  }

  private getChannelName(): string {
    return this.readVideoMetadata().channelName;
  }

  private readVideoMetadata() {
    const metadataKey = this.activeVideoKey || this.getVideoKey();
    if (this.cachedVideoMetadataKey === metadataKey) {
      return {
        title: this.cachedVideoTitle,
        channelName: this.cachedChannelName
      };
    }

    this.cachedVideoTitle =
      this.document.querySelector('meta[property="og:title"]')?.getAttribute('content') ??
      this.document.querySelector('h1 yt-formatted-string')?.textContent?.trim() ??
      this.document.title.replace(/\s*-\s*YouTube$/, '');
    this.cachedChannelName =
      this.document.querySelector('#channel-name a, ytd-channel-name a')?.textContent?.trim() ?? '';
    this.cachedVideoMetadataKey = metadataKey;

    return {
      title: this.cachedVideoTitle,
      channelName: this.cachedChannelName
    };
  }

  private readLocationState() {
    const href = this.window.location.href;
    if (this.cachedLocationHref === href) {
      return {
        pathname: this.cachedLocationPathname,
        search: this.cachedLocationSearch,
        videoKey: this.cachedLocationVideoKey
      };
    }

    const url = new URL(href);
    const videoId = url.searchParams.get('v');
    this.cachedLocationHref = href;
    this.cachedLocationPathname = url.pathname;
    this.cachedLocationSearch = url.search;
    this.cachedLocationVideoKey = videoId ? `${url.pathname}?v=${videoId}` : href;

    return {
      pathname: this.cachedLocationPathname,
      search: this.cachedLocationSearch,
      videoKey: this.cachedLocationVideoKey
    };
  }

  private shouldRetryTranscriptLookup(pageData: unknown, transcriptResult?: TranscriptExtractionResult | null): boolean {
    if (!this.isWatchPage()) {
      return false;
    }

    if (this.transcriptRetryExhaustedUrl === this.window.location.href) {
      return false;
    }

    const pageDataLooksEmpty =
      !pageData || (typeof pageData === 'object' && Object.keys(pageData as object).length === 0);

    if (pageDataLooksEmpty) {
      return this.transcriptRetryAttempt < 8;
    }

    if (
      transcriptResult?.status === 'missing' &&
      (
        ['parse-failed', 'transcript-empty', 'track-missing'].includes(transcriptResult.reason) ||
        (hasTranscriptSignals(pageData) && ['no-captions', 'fetch-failed'].includes(transcriptResult.reason))
      )
    ) {
      return this.transcriptRetryAttempt < 6;
    }

    return false;
  }

  private scheduleTranscriptRetry() {
    if (this.transcriptRetryTimer !== null) {
      return;
    }

    const delayMs = Math.min(250 * 2 ** this.transcriptRetryAttempt, 2200);
    this.transcriptRetryAttempt += 1;
    this.transcriptRetryTimer = this.window.setTimeout(() => {
      this.transcriptRetryTimer = null;
      void this.sync({ forceDataRefresh: true });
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

  private resetVideoCache() {
    this.activeVideoKey = '';
    this.resetResolvedDataCache();
  }

  private resetResolvedDataCache() {
    this.cachedPageData = {};
    this.cachedPageDataReady = false;
    this.cachedTranscriptResult = null;
    this.lastTranscriptResult = null;
    this.cachedVideoTitle = '';
    this.cachedChannelName = '';
    this.cachedVideoMetadataKey = '';
    this.cachedLocationHref = '';
    this.cachedLocationPathname = '';
    this.cachedLocationSearch = '';
    this.cachedLocationVideoKey = '';
  }
}

function readPlayerResponseFromInlineScripts(document: Document): unknown {
  for (const script of Array.from(document.scripts)) {
    const content = script.textContent;
    if (!content || !content.includes('ytInitialPlayerResponse')) {
      continue;
    }

    const parsed = extractAssignedObject(content, 'ytInitialPlayerResponse');
    if (parsed) {
      return parsed;
    }
  }

  return null;
}

function selectBestPlayerResponse(candidates: Array<unknown>) {
  const availableCandidates = candidates.filter(Boolean);
  if (availableCandidates.length === 0) {
    return null;
  }

  for (const candidate of availableCandidates) {
    if (hasTranscriptSignals(candidate)) {
      return candidate;
    }
  }

  return availableCandidates[0] ?? null;
}

function hasTranscriptSignals(value: unknown, maxDepth = 6, seen = new Set<unknown>()): boolean {
  if (maxDepth < 0 || !value || typeof value !== 'object' || seen.has(value)) {
    return false;
  }

  seen.add(value);
  const record = value as Record<string, unknown>;

  if (Array.isArray(record.captionTracks) && record.captionTracks.length > 0) {
    return true;
  }

  const captions = record.captions;
  if (captions && typeof captions === 'object') {
    const renderer = (captions as Record<string, unknown>).playerCaptionsTracklistRenderer;
    if (
      renderer &&
      typeof renderer === 'object' &&
      Array.isArray((renderer as Record<string, unknown>).captionTracks) &&
      ((renderer as Record<string, unknown>).captionTracks as unknown[]).length > 0
    ) {
      return true;
    }
  }

  if ('getTranscriptEndpoint' in record) {
    return true;
  }

  for (const nestedValue of Object.values(record)) {
    if (Array.isArray(nestedValue)) {
      for (const item of nestedValue) {
        if (hasTranscriptSignals(item, maxDepth - 1, seen)) {
          return true;
        }
      }
      continue;
    }

    if (hasTranscriptSignals(nestedValue, maxDepth - 1, seen)) {
      return true;
    }
  }

  return false;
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
  if (!canUseExtensionRuntime()) {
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
  source?: 'dom' | 'panel' | undefined;
  segments: Array<{
    text: string;
    startMs?: number | undefined;
    timestampText?: string | undefined;
  }>;
} | null;

function formatTimestamp(startMs: number) {
  const totalSeconds = Math.max(0, Math.floor(startMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function getSummarizeFailureMessage(error: unknown) {
  if (error instanceof Error) {
    if (/Unable to deliver prompt to provider tab/i.test(error.message)) {
      return 'Could not reach the provider tab. Try opening the provider and retrying.';
    }

    if (error.message.trim()) {
      return error.message;
    }
  }

  return 'Unable to summarize this video right now.';
}

function neverResolvingPromise<T = never>(): Promise<T> {
  return new Promise<T>(() => undefined);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildTimestampUrl(sourceUrl: string, startMs: number) {
  const url = new URL(sourceUrl);
  url.searchParams.set('t', `${Math.max(0, Math.floor(startMs / 1000))}s`);
  return url.toString();
}

function normalizeExportSegments(
  segments: Array<{ text: string; startMs?: number | undefined; timestampText?: string | undefined }>
) {
  const normalized: Array<{ text: string; startMs?: number | undefined; timestampText?: string | undefined }> = [];

  for (const segment of segments) {
    const text = segment.text.trim();
    if (!text) {
      continue;
    }

    const startMs = segment.startMs ?? parseTimestampTextToMs(segment.timestampText);
    const previous = normalized[normalized.length - 1];

    if (previous && previous.text === text) {
      const previousStartMs = previous.startMs ?? parseTimestampTextToMs(previous.timestampText);
      if (previousStartMs === startMs || (previousStartMs === undefined && startMs === undefined)) {
        if (previous.startMs === undefined && startMs !== undefined) {
          previous.startMs = startMs;
        }
        if (!previous.timestampText && segment.timestampText) {
          previous.timestampText = segment.timestampText;
        }
        continue;
      }
    }

    normalized.push({
      text,
      ...(startMs !== undefined ? { startMs } : {}),
      ...(segment.timestampText ? { timestampText: segment.timestampText } : {})
    });
  }

  return normalized;
}

function parseTimestampTextToMs(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const parts = value
    .trim()
    .split(':')
    .map((part) => Number.parseInt(part, 10));

  if (parts.length < 2 || parts.some((part) => !Number.isFinite(part) || part < 0)) {
    return undefined;
  }

  let totalSeconds = 0;
  for (const part of parts) {
    totalSeconds = totalSeconds * 60 + part;
  }

  return totalSeconds * 1000;
}

async function readTranscriptFromPageBridge(
  document: Document,
  options: { language?: string } = {}
): Promise<BridgedTranscript> {
  if (!canUseExtensionRuntime()) {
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
        detail: { requestId, language: options.language ?? '' }
      })
    );
  });
}

let pageBridgePromise: Promise<void> | null = null;

function ensurePageBridgeInjected(document: Document): Promise<void> {
  if (document.querySelector('script[data-yt-summary-page-bridge="true"]')) {
    return pageBridgePromise ?? Promise.resolve();
  }

  const pageBridgeUrl = getExtensionUrlSafely('content/page-bridge.js');
  if (!pageBridgeUrl) {
    pageBridgePromise = Promise.resolve();
    return pageBridgePromise;
  }

  pageBridgePromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.dataset.ytSummaryPageBridge = 'true';
    script.src = pageBridgeUrl;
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

function canUseExtensionRuntime() {
  return typeof chrome !== 'undefined' && typeof chrome.runtime?.getURL === 'function';
}

function getExtensionUrlSafely(path: string) {
  if (!canUseExtensionRuntime()) {
    return null;
  }

  try {
    return chrome.runtime.getURL(path);
  } catch (error) {
    if (isExtensionContextInvalidatedError(error)) {
      return null;
    }

    throw error;
  }
}

function isExtensionContextInvalidatedError(error: unknown) {
  return error instanceof Error && /Extension context invalidated/i.test(error.message);
}
