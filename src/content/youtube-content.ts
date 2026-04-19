import { TranscriptExtractor } from '@transcript/extractor';

import { shouldSyncForMutations } from './youtube-sync-filter';
import { YouTubePageController } from './youtube-controller';

declare const __DEV__: boolean;

function debounce<T extends (...args: never[]) => void>(callback: T, delayMs: number) {
  let timeoutId: number | undefined;
  return (...args: Parameters<T>) => {
    if (timeoutId) {
      window.clearTimeout(timeoutId);
    }
    timeoutId = window.setTimeout(() => callback(...args), delayMs);
  };
}

async function bootstrap() {
  const stateModule = await import('@shared/storage');
  const settingsState = new stateModule.ExtensionState(chrome.storage.local);
  const readControllerSettings = async () => {
    const settings = await settingsState.getSettings();
    return {
      defaultProvider: settings.defaultProvider,
      menuProviders: settings.menuProviders,
      summaryStyle: settings.summaryStyle,
      includeMetadata: settings.includeMetadata,
      preferredLanguage: settings.preferredLanguage,
      customPromptInstructions: settings.customPromptInstructions,
      enableClickableTimestamps: settings.enableClickableTimestamps,
      enableExportCopyTools: settings.enableExportCopyTools,
      enableQuickPromptPresets: settings.enableQuickPromptPresets,
      enableKeyboardShortcut: settings.enableKeyboardShortcut,
      enableCopyOnlyAction: settings.enableCopyOnlyAction
    };
  };
  const settings = await readControllerSettings();

  const controller = new YouTubePageController({
    document,
    window,
    transcriptExtractor: new TranscriptExtractor(),
    onSummarize: async (payload) => {
      try {
        const response = (await chrome.runtime.sendMessage({
          type: 'youtube:summarize',
          payload
        })) as { ok?: boolean; error?: string } | undefined;

        if (!response?.ok) {
          throw new Error(response?.error || 'Unable to summarize this video right now.');
        }
      } catch (error) {
        if (!isExtensionContextInvalidatedError(error)) {
          throw error;
        }
      }
    },
    settings
  });

  let pendingForceDataRefresh = false;
  const resync = debounce(() => {
    const forceDataRefresh = pendingForceDataRefresh;
    pendingForceDataRefresh = false;
    void controller.sync({ forceDataRefresh });
  }, 120);
  const scheduleSync = (forceDataRefresh = false) => {
    pendingForceDataRefresh = pendingForceDataRefresh || forceDataRefresh;
    resync();
  };

  await controller.sync({ forceDataRefresh: true });
  new MutationObserver((mutations) => {
    if (shouldSyncForMutations(mutations)) {
      scheduleSync();
    }
  }).observe(document.body ?? document.documentElement, {
    childList: true,
    subtree: true
  });
  window.addEventListener('popstate', () => scheduleSync(true));
  window.addEventListener('yt-navigate-finish', () => scheduleSync(true));
  document.addEventListener('yt-navigate-finish', () => scheduleSync(true));
  document.addEventListener('yt-page-data-updated', () => scheduleSync(true));
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.extensionSettings) {
      return;
    }

    void readControllerSettings()
      .then((nextSettings) => {
        controller.updateSettings(nextSettings);
        scheduleSync();
      })
      .catch((error) => {
        if (!isExtensionContextInvalidatedError(error)) {
          throw error;
        }
      });
  });

  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      (message as { type?: unknown }).type === 'youtube:trigger-primary-action'
    ) {
      void controller.triggerPrimaryAction();
    }

    return false;
  });

  if (__DEV__) {
    console.debug('[yt-summary] YouTube content script initialized');
  }
}

if (typeof chrome !== 'undefined' && window.location.hostname.endsWith('youtube.com')) {
  void bootstrap();
}

function isExtensionContextInvalidatedError(error: unknown) {
  return error instanceof Error && /Extension context invalidated/i.test(error.message);
}
