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
      const payload: ProviderInjectMessage = {
        type: 'provider:inject',
        payload: request
      };

      return sendMessageWithRetry(tabs, tabId, payload);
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
  const delays = [100, 250, 400, 700, 1000];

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

async function summarizeFromPayload(service: ReturnType<typeof createBackgroundService>, payload: SummarizePayload) {
  const settingsState = new ExtensionState(chrome.storage.local);
  const settings = await settingsState.getSettings();
  const prompt = buildPromptForProvider(payload, settings, payload.provider);
  const { tabId } = await service.openProviderTab({
    provider: payload.provider,
    prompt,
    sourceUrl: payload.url,
    title: payload.title
  });

  await service.dispatchPromptToProviderTab(tabId, {
    provider: payload.provider,
    prompt,
    sourceUrl: payload.url,
    autoSubmit: settings.autoSubmit
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  const service = createBackgroundService();

  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (isYouTubeSummarizeMessage(message)) {
      void summarizeFromPayload(service, message.payload);
    }

    return false;
  });
}

if (typeof chrome !== 'undefined' && chrome.action?.onClicked) {
  chrome.action.onClicked.addListener(() => {
    void chrome.runtime.openOptionsPage();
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
