import { beforeEach, describe, expect, it } from 'vitest';

import { initializeOptionsPage } from '@content/../options/main';
import { DEFAULT_SETTINGS } from '@shared/storage';
import type { ExtensionSettings } from '@shared/types';

function setupOptionsDom() {
  document.body.innerHTML = `
    <form id="options-form">
      <select name="defaultProvider">
        <option value="chatgpt">ChatGPT</option>
        <option value="gemini">Gemini</option>
        <option value="claude">Claude</option>
      </select>
      <select name="summaryStyle">
        <option value="concise">Concise</option>
        <option value="detailed">Detailed</option>
        <option value="bullets">Bullets</option>
      </select>
      <input name="preferredLanguage" />
      <input name="autoSubmit" type="checkbox" />
      <input name="includeMetadata" type="checkbox" />
      <input name="reuseProviderTab" type="checkbox" />
      <input name="allowFallbackWithoutTranscript" type="checkbox" />
      <button type="submit">Save</button>
      <p id="status"></p>
    </form>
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
        preferredLanguage: 'Español'
      }),
      updateSettings: async () => undefined
    };

    await initializeOptionsPage(document, storage);

    expect((document.querySelector('[name="defaultProvider"]') as HTMLSelectElement).value).toBe(
      'claude'
    );
    expect((document.querySelector('[name="preferredLanguage"]') as HTMLInputElement).value).toBe(
      'Español'
    );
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
    (document.querySelector('[name="allowFallbackWithoutTranscript"]') as HTMLInputElement).checked = true;
    (document.querySelector('[name="preferredLanguage"]') as HTMLInputElement).value = 'Deutsch';

    document.querySelector('form')?.dispatchEvent(new Event('submit'));

    expect(updates).toEqual([
      expect.objectContaining({
        defaultProvider: 'gemini',
        allowFallbackWithoutTranscript: true,
        preferredLanguage: 'Deutsch'
      })
    ]);
    expect(document.querySelector('#status')?.textContent).toContain('Saved');
  });
});
