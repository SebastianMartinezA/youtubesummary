import { TranscriptExtractor } from '@transcript/extractor';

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
  const settings = await settingsState.getSettings();

  const controller = new YouTubePageController({
    document,
    window,
    transcriptExtractor: new TranscriptExtractor(),
    onSummarize: async (payload) => {
      chrome.runtime.sendMessage({
        type: 'youtube:summarize',
        payload
      });
    },
    settings: {
      allowFallbackWithoutTranscript: settings.allowFallbackWithoutTranscript,
      defaultProvider: settings.defaultProvider
    }
  });

  const resync = debounce(() => {
    void controller.sync();
  }, 120);

  await controller.sync();
  new MutationObserver(resync).observe(document.documentElement, {
    childList: true,
    subtree: true
  });
  window.addEventListener('popstate', resync);

  if (__DEV__) {
    console.debug('[yt-summary] YouTube content script initialized');
  }
}

if (typeof chrome !== 'undefined' && window.location.hostname.endsWith('youtube.com')) {
  void bootstrap();
}
