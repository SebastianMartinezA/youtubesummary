import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildRecoveryStateKey,
  DEFAULT_SETTINGS,
  ExtensionState
} from '@shared/storage';
import type { PromptRecoveryState } from '@shared/types';

function createChromeStorageMock() {
  const data = new Map<string, unknown>();

  return {
    data,
    area: {
      async get(keys?: string | string[] | Record<string, unknown>) {
        if (typeof keys === 'string') {
          return { [keys]: data.get(keys) };
        }

        if (Array.isArray(keys)) {
          return Object.fromEntries(keys.map((key) => [key, data.get(key)]));
        }

        if (keys && typeof keys === 'object') {
          return Object.fromEntries(
            Object.entries(keys).map(([key, fallback]) => [key, data.get(key) ?? fallback])
          );
        }

        return Object.fromEntries(data.entries());
      },
      async set(next: Record<string, unknown>) {
        for (const [key, value] of Object.entries(next)) {
          data.set(key, value);
        }
      },
      async remove(key: string | string[]) {
        for (const entry of Array.isArray(key) ? key : [key]) {
          data.delete(entry);
        }
      }
    }
  };
}

describe('ExtensionState', () => {
  const storageMock = createChromeStorageMock();
  const state = new ExtensionState(storageMock.area);

  beforeEach(() => {
    storageMock.data.clear();
  });

  it('returns default settings when storage is empty', async () => {
    await expect(state.getSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      reuseProviderTab: false
    });
  });

  it('defaults advanced features to off', async () => {
    await expect(state.getSettings()).resolves.toEqual(
      expect.objectContaining({
        enableClickableTimestamps: false,
        enableExportCopyTools: false,
        enableQuickPromptPresets: false,
        enableKeyboardShortcut: false,
        enableCopyOnlyAction: false
      })
    );
  });

  it('defaults the options theme to system', async () => {
    await expect(state.getSettings()).resolves.toEqual(
      expect.objectContaining({
        optionsTheme: 'system'
      })
    );
  });

  it('derives the preferred language default from the system locale', async () => {
    const languageGetter = vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('es-AR');

    await expect(state.getSettings()).resolves.toEqual(
      expect.objectContaining({
        preferredLanguage: 'Spanish'
      })
    );

    languageGetter.mockRestore();
  });

  it('merges partial persisted settings with defaults', async () => {
    await storageMock.area.set({
      extensionSettings: {
        defaultProvider: 'gemini',
        summaryStyle: 'super_concise'
      }
    });

    await expect(state.getSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      defaultProvider: 'gemini',
      summaryStyle: 'super_concise'
    });
  });

  it('stores settings updates defensively', async () => {
    await state.updateSettings({
      defaultProvider: 'claude',
      preferredLanguage: 'German',
      autoSubmit: false,
      optionsTheme: 'dark'
    });

    await expect(state.getSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      defaultProvider: 'claude',
      preferredLanguage: 'German',
      customPromptInstructions: '',
      autoSubmit: false,
      optionsTheme: 'dark'
    });
  });

  it('persists keyed prompt recovery states and clears them selectively', async () => {
    const recoveryState: PromptRecoveryState = {
      provider: 'chatgpt',
      sourceUrl: 'https://www.youtube.com/watch?v=abc123',
      prompt: 'Summarize this',
      createdAt: 123,
      title: 'Example video'
    };
    const otherState: PromptRecoveryState = {
      provider: 'gemini',
      sourceUrl: 'https://www.youtube.com/watch?v=xyz789',
      prompt: 'Summarize that',
      createdAt: 456
    };

    await state.saveRecoveryState(recoveryState);
    await state.saveRecoveryState(otherState);
    await expect(
      state.getRecoveryState({
        provider: recoveryState.provider,
        sourceUrl: recoveryState.sourceUrl
      })
    ).resolves.toEqual(recoveryState);
    await expect(state.getRecoveryStates()).resolves.toEqual({
      [buildRecoveryStateKey(recoveryState)]: recoveryState,
      [buildRecoveryStateKey(otherState)]: otherState
    });

    await state.clearRecoveryState({
      provider: recoveryState.provider,
      sourceUrl: recoveryState.sourceUrl
    });
    await expect(
      state.getRecoveryState({
        provider: recoveryState.provider,
        sourceUrl: recoveryState.sourceUrl
      })
    ).resolves.toBeNull();
    await expect(
      state.getRecoveryState({
        provider: otherState.provider,
        sourceUrl: otherState.sourceUrl
      })
    ).resolves.toEqual(otherState);
  });
});
