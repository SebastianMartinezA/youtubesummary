import { getProviderAdapter } from '@providers/index';
import { buildPromptForProvider } from '@prompt/builder';
import { ExtensionState } from '@shared/storage';
import type {
  OpenProviderRequest,
  ProviderInjectMessage,
  ProviderInjectionRequest,
  ProviderPingMessage,
  ProviderPingResponse,
  SummarizePayload
} from '@shared/messages';
import type { ExtensionSettings, PromptRecoveryState, ProviderId } from '@shared/types';
type TabRecord = {
  id?: number;
  url?: string;
};

interface TabsApi {
  query(queryInfo: chrome.tabs.QueryInfo): Promise<TabRecord[]>;
  create(createProperties: chrome.tabs.CreateProperties): Promise<TabRecord>;
  update(tabId: number, updateProperties: chrome.tabs.UpdateProperties): Promise<TabRecord>;
  sendMessage(tabId: number, message: unknown): Promise<unknown>;
}

interface ActiveTabMessenger {
  query(queryInfo: chrome.tabs.QueryInfo): Promise<TabRecord[]>;
  sendMessage(tabId: number, message: unknown): Promise<unknown>;
}

interface BackgroundDependencies {
  state: Pick<ExtensionState, 'getSettings' | 'saveRecoveryState'>;
  tabs: TabsApi;
}

function providerUrl(provider: ProviderId): string {
  return getProviderAdapter(provider).targetUrl;
}

export function createBackgroundService(dependencies?: Partial<BackgroundDependencies>) {
  const state = dependencies?.state ?? new ExtensionState(chrome.storage.local);
  const tabs = dependencies?.tabs ?? (chrome.tabs as unknown as TabsApi);

  return {
    async openProviderTab(request: OpenProviderRequest) {
      const settings = await state.getSettings();
      const targetUrl = providerUrl(request.provider);
      const tab = await getOrCreateProviderTab(tabs, settings, request.provider, targetUrl);

      const recoveryState: PromptRecoveryState = {
        provider: request.provider,
        sourceUrl: request.sourceUrl,
        prompt: request.prompt,
        createdAt: Date.now(),
        ...(request.title ? { title: request.title } : {})
      };

      await state.saveRecoveryState(recoveryState);

      return {
        tabId: tab.id ?? -1,
        url: tab.url ?? targetUrl
      };
    },

    async dispatchPromptToProviderTab(tabId: number, request: ProviderInjectionRequest) {
      await waitForProviderTabReady(tabs, tabId, request.provider);

      const payload: ProviderInjectMessage = {
        type: 'provider:inject',
        payload: request
      };

      return sendMessageWithRetry(tabs, tabId, payload);
    },

    async triggerPrimaryActionForActiveTab(activeTabs: ActiveTabMessenger = tabs) {
      const settings = await state.getSettings();
      if (!settings.enableKeyboardShortcut) {
        return false;
      }

      const [activeTab] = await activeTabs.query({
        active: true,
        currentWindow: true
      });

      if (activeTab?.id === undefined || !activeTab.url?.startsWith('https://www.youtube.com/watch')) {
        return false;
      }

      await activeTabs.sendMessage(activeTab.id, { type: 'youtube:trigger-primary-action' });
      return true;
    },

    async summarize(payload: SummarizePayload) {
      await summarizeFromPayload(state, tabs, payload);
      return { ok: true as const };
    }
  };
}

async function getOrCreateProviderTab(
  tabs: TabsApi,
  settings: ExtensionSettings,
  provider: ProviderId,
  targetUrl: string
) {
  if (settings.reuseProviderTab) {
    const origin = new URL(targetUrl).origin;
    const matchingTabs = await tabs.query({
      url: `${origin}/*`
    });

    for (const existing of matchingTabs) {
      if (existing.id === undefined || !existing.url?.startsWith(origin)) {
        continue;
      }

      const response = await pingProviderTab(tabs, existing.id, provider);
      if (!response?.ready) {
        continue;
      }

      return tabs.update(existing.id, { active: true });
    }
  }

  return tabs.create({ url: targetUrl, active: true });
}

async function pingProviderTab(
  tabs: TabsApi,
  tabId: number,
  provider: ProviderId
): Promise<ProviderPingResponse | null> {
  const payload: ProviderPingMessage = {
    type: 'provider:ping',
    payload: { provider }
  };

  try {
    const response = await tabs.sendMessage(tabId, payload);
    if (isProviderPingResponse(response, provider)) {
      return response;
    }
  } catch {
    // Ignore tabs that cannot answer because their content script is not ready.
  }

  return null;
}

async function sendMessageWithRetry(tabs: TabsApi, tabId: number, payload: ProviderInjectMessage) {
  const delays = [120, 250, 400, 700, 1100, 1600, 2400];

  for (const delayMs of [0, ...delays]) {
    if (delayMs > 0) {
      await sleep(delayMs);
    }

    try {
      return await tabs.sendMessage(tabId, payload);
    } catch {
      // Retry until the provider tab content script is ready.
    }
  }

  throw new Error('Unable to deliver prompt to provider tab');
}

async function waitForProviderTabReady(tabs: TabsApi, tabId: number, provider: ProviderId) {
  const delays = [100, 220, 380, 650, 1000, 1500, 2200];

  for (const delayMs of [0, ...delays]) {
    if (delayMs > 0) {
      await sleep(delayMs);
    }

    const response = await pingProviderTab(tabs, tabId, provider);
    if (response?.ready) {
      return true;
    }
  }

  return false;
}

async function summarizeFromPayload(
  state: Pick<ExtensionState, 'getSettings' | 'saveRecoveryState'>,
  tabs: TabsApi,
  payload: SummarizePayload
) {
  const settings = await state.getSettings();
  const effectiveSettings = {
    ...settings,
    ...(payload.summaryStyleOverride ? { summaryStyle: payload.summaryStyleOverride } : {})
  };
  const prompt = buildPromptForProvider(payload, effectiveSettings, payload.provider);
  const targetUrl = providerUrl(payload.provider);
  const tab = await getOrCreateProviderTab(tabs, settings, payload.provider, targetUrl);

  const recoveryState: PromptRecoveryState = {
    provider: payload.provider,
    sourceUrl: payload.url,
    prompt,
    createdAt: Date.now(),
    ...(payload.title ? { title: payload.title } : {})
  };

  await state.saveRecoveryState(recoveryState);
  const tabId = tab.id ?? -1;
  await waitForProviderTabReady(tabs, tabId, payload.provider);
  await sendMessageWithRetry(tabs, tabId, {
    type: 'provider:inject',
    payload: {
      provider: payload.provider,
      prompt,
      sourceUrl: payload.url,
      autoSubmit: settings.autoSubmit
    }
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  const service = createBackgroundService();

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (isYouTubeSummarizeMessage(message)) {
      void service
        .summarize(message.payload)
        .then((response) => sendResponse(response))
        .catch((error) => {
          sendResponse({
            ok: false,
            error:
              error instanceof Error ? error.message : 'Unable to summarize this video right now.'
          });
        });
      return true;
    }

    return false;
  });
}

if (typeof chrome !== 'undefined' && chrome.action?.onClicked) {
  chrome.action.onClicked.addListener(() => {
    void chrome.runtime.openOptionsPage();
  });
}

if (typeof chrome !== 'undefined' && chrome.commands?.onCommand) {
  const service = createBackgroundService();
  chrome.commands.onCommand.addListener((command) => {
    if (command === 'trigger-primary-action') {
      void service.triggerPrimaryActionForActiveTab();
    }
  });
}

function isYouTubeSummarizeMessage(message: unknown): message is { type: 'youtube:summarize'; payload: SummarizePayload } {
  return (
    typeof message === 'object' &&
    message !== null &&
    'type' in message &&
    'payload' in message &&
    (message as { type?: unknown }).type === 'youtube:summarize'
  );
}

function isProviderPingResponse(value: unknown, provider: ProviderId): value is ProviderPingResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'provider' in value &&
    'ready' in value &&
    'pageState' in value &&
    (value as { provider?: unknown }).provider === provider &&
    typeof (value as { ready?: unknown }).ready === 'boolean'
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
