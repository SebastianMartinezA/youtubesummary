import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createBackgroundService } from '@content/../background/index';
import type { ExtensionSettings } from '@shared/types';

const settings: ExtensionSettings = {
  defaultProvider: 'chatgpt',
  autoSubmit: true,
  summaryStyle: 'concise',
  optionsTheme: 'system',
  includeMetadata: true,
  preferredLanguage: 'English',
  customPromptInstructions: '',
  menuProviders: ['chatgpt', 'gemini', 'claude'],
  reuseProviderTab: true,
  enableClickableTimestamps: false,
  enableExportCopyTools: false,
  enableQuickPromptPresets: false,
  enableKeyboardShortcut: false,
  enableCopyOnlyAction: false,
  devLogging: false
};

describe('background service', () => {
  const state = {
    getSettings: vi.fn(async () => settings),
    saveRecoveryState: vi.fn(async () => undefined)
  };
  const tabs = {
    query: vi.fn(async () => [{ id: 7, url: 'https://chatgpt.com/' }]),
    create: vi.fn(async () => ({ id: 9, url: 'https://chatgpt.com/' })),
    update: vi.fn(async () => ({ id: 7, url: 'https://chatgpt.com/' })),
    sendMessage: vi.fn(async (_tabId: number, message: { type: string; payload?: { provider?: string } }) =>
      message.type === 'provider:ping'
        ? { provider: message.payload?.provider ?? 'chatgpt', ready: true, pageState: 'ready' }
        : { ok: true }
    )
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reuses an existing provider tab when configured', async () => {
    const service = createBackgroundService({
      state,
      tabs
    });

    const result = await service.openProviderTab({
      provider: 'chatgpt',
      prompt: 'Summarize this',
      sourceUrl: 'https://www.youtube.com/watch?v=abc'
    });

    expect(tabs.query).toHaveBeenCalled();
    expect(tabs.sendMessage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ type: 'provider:ping' })
    );
    expect(tabs.update).toHaveBeenCalledWith(7, { active: true });
    expect(result.tabId).toBe(7);
    expect(state.saveRecoveryState).toHaveBeenCalled();
  });

  it('creates a new provider tab when no existing tab responds as ready', async () => {
    tabs.query.mockResolvedValueOnce([{ id: 11, url: 'https://gemini.google.com/' }]);
    tabs.sendMessage.mockResolvedValueOnce({
      provider: 'gemini',
      ready: false,
      pageState: 'loading'
    });
    tabs.create.mockResolvedValueOnce({ id: 15, url: 'https://gemini.google.com/app' });

    const service = createBackgroundService({
      state,
      tabs
    });

    const result = await service.openProviderTab({
      provider: 'gemini',
      prompt: 'Summarize this',
      sourceUrl: 'https://www.youtube.com/watch?v=abc'
    });

    expect(tabs.create).toHaveBeenCalledWith({
      url: 'https://gemini.google.com/app',
      active: true
    });
    expect(result.tabId).toBe(15);
  });

  it('creates a new provider tab when reuse is disabled', async () => {
    state.getSettings.mockResolvedValueOnce({
      ...settings,
      reuseProviderTab: false
    });

    const service = createBackgroundService({
      state,
      tabs
    });

    const result = await service.openProviderTab({
      provider: 'gemini',
      prompt: 'Summarize this',
      sourceUrl: 'https://www.youtube.com/watch?v=abc'
    });

    expect(tabs.create).toHaveBeenCalledWith({
      url: 'https://gemini.google.com/app',
      active: true
    });
    expect(result.tabId).toBe(9);
  });

  it('opens Z.ai on the real chat host', async () => {
    tabs.create.mockResolvedValueOnce({ id: 21, url: 'https://chat.z.ai/' });
    state.getSettings.mockResolvedValueOnce({
      ...settings,
      reuseProviderTab: false
    });

    const service = createBackgroundService({
      state,
      tabs
    });

    const result = await service.openProviderTab({
      provider: 'zai',
      prompt: 'Summarize this',
      sourceUrl: 'https://www.youtube.com/watch?v=abc'
    });

    expect(tabs.create).toHaveBeenCalledWith({
      url: 'https://chat.z.ai/',
      active: true
    });
    expect(result.tabId).toBe(21);
  });

  it('sends prompt payloads to provider tabs', async () => {
    const service = createBackgroundService({
      state,
      tabs
    });

    await service.dispatchPromptToProviderTab(7, {
      provider: 'claude',
      prompt: 'Summarize this',
      sourceUrl: 'https://www.youtube.com/watch?v=abc',
      autoSubmit: false
    });

    expect(tabs.sendMessage).toHaveBeenCalledWith(7, expect.objectContaining({ type: 'provider:inject' }));
  });

  it('waits through a slow provider boot before delivering the prompt', async () => {
    vi.useFakeTimers();

    const delayedTabs = {
      ...tabs,
      sendMessage: vi
        .fn()
        .mockRejectedValueOnce(new Error('not ready'))
        .mockRejectedValueOnce(new Error('not ready'))
        .mockRejectedValueOnce(new Error('not ready'))
        .mockRejectedValueOnce(new Error('not ready'))
        .mockRejectedValueOnce(new Error('not ready'))
        .mockResolvedValueOnce({
          provider: 'kimi',
          ready: true,
          pageState: 'ready'
        })
        .mockResolvedValueOnce({ ok: true })
    };

    const service = createBackgroundService({
      state,
      tabs: delayedTabs
    });

    const dispatchPromise = service.dispatchPromptToProviderTab(7, {
      provider: 'kimi',
      prompt: 'Summarize this',
      sourceUrl: 'https://www.youtube.com/watch?v=abc',
      autoSubmit: true
    });

    await vi.advanceTimersByTimeAsync(8000);

    await expect(dispatchPromise).resolves.toEqual({ ok: true });
    vi.useRealTimers();
  });

  it('does not trigger the keyboard shortcut flow when the setting is disabled', async () => {
    const service = createBackgroundService({
      state,
      tabs
    });

    await expect(
      service.triggerPrimaryActionForActiveTab({
        query: vi.fn(async () => [{ id: 99, url: 'https://www.youtube.com/watch?v=abc' }]),
        sendMessage: vi.fn(async () => ({ ok: true }))
      })
    ).resolves.toBe(false);
  });

  it('can summarize from a payload and surfaces provider delivery failures to the caller', async () => {
    vi.useFakeTimers();
    state.getSettings.mockResolvedValueOnce({
      ...settings,
      reuseProviderTab: false
    });
    const failingTabs = {
      ...tabs,
      sendMessage: vi
        .fn()
        .mockResolvedValueOnce({ provider: 'chatgpt', ready: true, pageState: 'ready' })
        .mockRejectedValue(new Error('not ready'))
    };

    const service = createBackgroundService({
      state,
      tabs: failingTabs
    });

    const summarizePromise = service.summarize({
      provider: 'chatgpt',
      title: 'Video title',
      channelName: 'Channel',
      url: 'https://www.youtube.com/watch?v=abc',
      transcriptText: 'One two three',
      transcriptWasFallback: false
    });
    const rejectionExpectation = expect(summarizePromise).rejects.toThrow(
      'Unable to deliver prompt to provider tab'
    );

    await vi.advanceTimersByTimeAsync(9000);

    await rejectionExpectation;
    vi.useRealTimers();
  });
});
