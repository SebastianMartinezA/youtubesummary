import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createBackgroundService } from '@content/../background/index';
import type { ExtensionSettings } from '@shared/types';

const settings: ExtensionSettings = {
  defaultProvider: 'chatgpt',
  autoSubmit: true,
  summaryStyle: 'concise',
  includeMetadata: true,
  preferredLanguage: 'English',
  reuseProviderTab: true,
  allowFallbackWithoutTranscript: false,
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
    sendMessage: vi.fn(async (_tabId: number, message: { type: string }) =>
      message.type === 'provider:ping'
        ? { provider: 'chatgpt', ready: true, pageState: 'ready' }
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
});
