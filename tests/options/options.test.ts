import { beforeEach, describe, expect, it, vi } from 'vitest';

import { initializeOptionsPage } from '@content/../options/main';
import { DEFAULT_SETTINGS } from '@shared/storage';
import type { ExtensionSettings } from '@shared/types';

function setupOptionsDom() {
  document.body.innerHTML = `
    <div class="options-toolbar">
      <input name="optionsTheme" type="hidden" value="system" />
      <div data-theme-control="true">
        <button type="button" data-theme-option="system">Sistema</button>
        <button type="button" data-theme-option="light">Claro</button>
        <button type="button" data-theme-option="dark">Oscuro</button>
      </div>
    </div>
    <main class="options-shell">
      <h1>Summary for Youtube</h1>
    <p class="intro">Configure the default provider and how summaries are generated.</p>
    <form id="options-form">
      <select name="defaultProvider">
        <option value="chatgpt">ChatGPT</option>
        <option value="gemini">Gemini</option>
        <option value="claude">Claude</option>
        <option value="deepseek">DeepSeek</option>
        <option value="grok">Grok</option>
        <option value="kimi">Kimi</option>
        <option value="zai">Z.ai</option>
      </select>
      <select name="summaryStyle">
        <option value="super_concise">Super concise</option>
        <option value="concise">Concise</option>
        <option value="detailed">Detailed</option>
        <option value="bullets">Bullets</option>
        <option value="custom">Custom</option>
      </select>
      <select name="preferredLanguagePreset">
        <option value="English">English</option>
        <option value="Spanish">Spanish</option>
        <option value="Portuguese">Portuguese</option>
        <option value="French">French</option>
        <option value="German">German</option>
        <option value="Italian">Italian</option>
        <option value="Japanese">Japanese</option>
        <option value="Korean">Korean</option>
        <option value="Chinese">Chinese</option>
        <option value="Arabic">Arabic</option>
        <option value="Hindi">Hindi</option>
        <option value="Russian">Russian</option>
        <option value="__other__">Other</option>
      </select>
      <input name="preferredLanguageCustom" />
      <textarea name="customPromptInstructions"></textarea>
      <details data-advanced-features>
        <summary>Advanced features</summary>
        <div data-export-tools-group>
          <input name="enableExportCopyTools" type="checkbox" />
          <div data-timestamp-option>
            <input name="enableClickableTimestamps" type="checkbox" />
          </div>
        </div>
        <input name="enableQuickPromptPresets" type="checkbox" />
        <input name="enableKeyboardShortcut" type="checkbox" />
        <input name="enableCopyOnlyAction" type="checkbox" />
      </details>
      <input name="menuProviders" type="checkbox" value="chatgpt" />
      <input name="menuProviders" type="checkbox" value="gemini" />
      <input name="menuProviders" type="checkbox" value="claude" />
      <input name="menuProviders" type="checkbox" value="deepseek" />
      <input name="menuProviders" type="checkbox" value="grok" />
      <input name="menuProviders" type="checkbox" value="kimi" />
      <input name="menuProviders" type="checkbox" value="zai" />
      <input name="autoSubmit" type="checkbox" />
      <input name="includeMetadata" type="checkbox" />
      <input name="reuseProviderTab" type="checkbox" />
      <button type="submit">Save</button>
      <p id="status"></p>
    </form>
    </main>
  `;
}

describe('options page', () => {
  beforeEach(() => {
    setupOptionsDom();
  });

  it('loads existing settings into the form', async () => {
    const storage = {
      getSettings: async () => ({
        ...DEFAULT_SETTINGS,
        defaultProvider: 'claude' as const,
        preferredLanguage: 'Español',
        summaryStyle: 'custom' as const,
        optionsTheme: 'dark' as const,
        customPromptInstructions: 'Keep it focused on tradeoffs.',
        menuProviders: ['claude', 'grok', 'zai'] as ExtensionSettings['menuProviders'],
        enableClickableTimestamps: true,
        enableExportCopyTools: true,
        enableQuickPromptPresets: true
      }),
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    expect((document.querySelector('[name="defaultProvider"]') as HTMLSelectElement).value).toBe(
      'claude'
    );
    expect(
      (document.querySelector('[name="preferredLanguagePreset"]') as HTMLSelectElement).value
    ).toBe('__other__');
    expect((document.querySelector('[name="preferredLanguageCustom"]') as HTMLInputElement).value).toBe(
      'Español'
    );
    expect((document.querySelector('[name="summaryStyle"]') as HTMLSelectElement).value).toBe('custom');
    expect((document.querySelector('[name="optionsTheme"]') as HTMLInputElement).value).toBe('dark');
    expect(document.body.dataset.theme).toBe('dark');
    expect((document.querySelector('[data-theme-option="dark"]') as HTMLButtonElement).dataset.selected).toBe('true');
    expect((document.querySelector('[name="customPromptInstructions"]') as HTMLTextAreaElement).value).toBe(
      'Keep it focused on tradeoffs.'
    );
    expect((document.querySelector('[name="enableClickableTimestamps"]') as HTMLInputElement).checked).toBe(true);
    expect((document.querySelector('[name="enableExportCopyTools"]') as HTMLInputElement).checked).toBe(true);
    expect((document.querySelector('[name="enableQuickPromptPresets"]') as HTMLInputElement).checked).toBe(true);
    expect(
      Array.from(document.querySelectorAll<HTMLInputElement>('[name="menuProviders"]:checked')).map((input) => input.value)
    ).toEqual(['claude', 'grok', 'zai']);
  });

  it('keeps advanced features collapsed by default and disables timestamps until export tools are enabled', async () => {
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    const advanced = document.querySelector('[data-advanced-features]') as HTMLDetailsElement;
    const exportTools = document.querySelector('[name="enableExportCopyTools"]') as HTMLInputElement;
    const timestamps = document.querySelector('[name="enableClickableTimestamps"]') as HTMLInputElement;
    const timestampOption = document.querySelector('[data-timestamp-option]') as HTMLElement;

    expect(advanced.open).toBe(false);
    expect(exportTools.checked).toBe(false);
    expect(timestamps.disabled).toBe(true);
    expect(timestampOption.dataset.disabled).toBe('true');

    exportTools.checked = true;
    exportTools.dispatchEvent(new Event('change'));

    expect(timestamps.disabled).toBe(false);
    expect(timestampOption.dataset.disabled).toBe('false');
  });

  it('renders the theme control in the top toolbar and updates the selected segment immediately', async () => {
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    const toolbar = document.querySelector('.options-toolbar');
    const darkButton = document.querySelector('[data-theme-option="dark"]') as HTMLButtonElement;
    const systemButton = document.querySelector('[data-theme-option="system"]') as HTMLButtonElement;
    const hiddenInput = document.querySelector('[name="optionsTheme"]') as HTMLInputElement;

    expect(toolbar?.contains(darkButton)).toBe(true);
    darkButton.click();

    expect(hiddenInput.value).toBe('dark');
    expect(darkButton.dataset.selected).toBe('true');
    expect(systemButton.dataset.selected).toBe('false');
    expect(document.body.dataset.theme).toBe('dark');
  });

  it('visually locks additional hold-menu providers once three are selected', async () => {
    const storage = {
      getSettings: async () => ({
        ...DEFAULT_SETTINGS,
        menuProviders: ['chatgpt', 'gemini', 'claude'] as ExtensionSettings['menuProviders']
      }),
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    const chatgpt = document.querySelector(
      '[name="menuProviders"][value="chatgpt"]'
    ) as HTMLInputElement;
    const gemini = document.querySelector(
      '[name="menuProviders"][value="gemini"]'
    ) as HTMLInputElement;
    const claude = document.querySelector(
      '[name="menuProviders"][value="claude"]'
    ) as HTMLInputElement;
    const deepseek = document.querySelector(
      '[name="menuProviders"][value="deepseek"]'
    ) as HTMLInputElement;

    expect(chatgpt.disabled).toBe(false);
    expect(gemini.disabled).toBe(false);
    expect(claude.disabled).toBe(false);
    expect(deepseek.disabled).toBe(true);

    claude.checked = false;
    claude.dispatchEvent(new Event('change'));

    expect(deepseek.disabled).toBe(false);
  });

  it('saves updated settings from the form', async () => {
    const updates: unknown[] = [];
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async (next: Partial<ExtensionSettings>) => {
        updates.push(next);
      }
    };

    await initializeOptionsPage(document, storage);

    (document.querySelector('[name="defaultProvider"]') as HTMLSelectElement).value = 'gemini';
    (document.querySelector('[name="summaryStyle"]') as HTMLSelectElement).value = 'custom';
    (document.querySelector('[data-theme-option="light"]') as HTMLButtonElement).click();
    document.querySelector('[name="summaryStyle"]')?.dispatchEvent(new Event('change'));
    (document.querySelector('[name="preferredLanguagePreset"]') as HTMLSelectElement).value = '__other__';
    document
      .querySelector('[name="preferredLanguagePreset"]')
      ?.dispatchEvent(new Event('change'));
    (document.querySelector('[name="preferredLanguageCustom"]') as HTMLInputElement).value = 'Deutsch';
    (document.querySelector('[name="customPromptInstructions"]') as HTMLTextAreaElement).value =
      'Summarize only the key arguments and end with one recommendation.';
    (document.querySelector('[name="enableClickableTimestamps"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="enableExportCopyTools"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="enableQuickPromptPresets"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="enableKeyboardShortcut"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="enableCopyOnlyAction"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="menuProviders"][value="chatgpt"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="menuProviders"][value="gemini"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="menuProviders"][value="claude"]') as HTMLInputElement).checked = false;
    (document.querySelector('[name="menuProviders"][value="deepseek"]') as HTMLInputElement).checked = true;

    document.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(updates).toEqual([
      expect.objectContaining({
        defaultProvider: 'gemini',
        summaryStyle: 'custom',
        optionsTheme: 'light',
        preferredLanguage: 'Deutsch',
        customPromptInstructions: 'Summarize only the key arguments and end with one recommendation.',
        menuProviders: ['chatgpt', 'gemini', 'deepseek'],
        enableClickableTimestamps: true,
        enableExportCopyTools: true,
        enableQuickPromptPresets: true,
        enableKeyboardShortcut: true,
        enableCopyOnlyAction: true
      })
    ]);
    expect(document.querySelector('#status')?.textContent).toContain('Saved');
  });

  it('does not persist clickable timestamps when export tools are disabled', async () => {
    const updates: unknown[] = [];
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async (next: Partial<ExtensionSettings>) => {
        updates.push(next);
      }
    };

    await initializeOptionsPage(document, storage);

    (document.querySelector('[name="enableClickableTimestamps"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="enableExportCopyTools"]') as HTMLInputElement).checked = false;

    document.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(updates).toEqual([
      expect.objectContaining({
        enableExportCopyTools: false,
        enableClickableTimestamps: false
      })
    ]);
  });

  it('keeps the custom language input empty when selecting Other', async () => {
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    const preset = document.querySelector('[name="preferredLanguagePreset"]') as HTMLSelectElement;
    const custom = document.querySelector('[name="preferredLanguageCustom"]') as HTMLInputElement;

    custom.value = 'Spanish';
    preset.value = '__other__';
    preset.dispatchEvent(new Event('change'));

    expect(custom.value).toBe('');
    expect(custom.hidden).toBe(false);
  });

  it('does not save a custom style when the instructions are empty', async () => {
    const updates: unknown[] = [];
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async (next: Partial<ExtensionSettings>) => {
        updates.push(next);
      }
    };

    await initializeOptionsPage(document, storage);

    (document.querySelector('[name="summaryStyle"]') as HTMLSelectElement).value = 'custom';
    document.querySelector('[name="summaryStyle"]')?.dispatchEvent(new Event('change'));
    (document.querySelector('[name="customPromptInstructions"]') as HTMLTextAreaElement).value = '   ';

    document.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(updates).toEqual([]);
    expect(document.querySelector('#status')?.textContent).toContain('Custom instructions are required');
  });

  it('does not save when more than three long-press providers are selected', async () => {
    const updates: unknown[] = [];
    const storage = {
      getSettings: async () => DEFAULT_SETTINGS,
      updateSettings: async (next: Partial<ExtensionSettings>) => {
        updates.push(next);
      }
    };

    await initializeOptionsPage(document, storage);

    for (const value of ['chatgpt', 'gemini', 'claude', 'deepseek']) {
      (document.querySelector(`[name="menuProviders"][value="${value}"]`) as HTMLInputElement).checked = true;
    }

    document.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(updates).toEqual([]);
    expect(document.querySelector('#status')?.textContent).toContain('Choose up to 3 providers');
  });

  it('applies the system dark theme when the OS preference is dark', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-color-scheme: dark)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      }))
    );

    const storage = {
      getSettings: async () => ({
        ...DEFAULT_SETTINGS,
        optionsTheme: 'system' as const
      }),
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    expect((document.querySelector('[name="optionsTheme"]') as HTMLInputElement).value).toBe('system');
    expect(document.body.dataset.theme).toBe('dark');
    expect((document.querySelector('[data-theme-option="system"]') as HTMLButtonElement).dataset.selected).toBe('true');

    vi.unstubAllGlobals();
  });
});
