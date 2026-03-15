import { ExtensionState } from '@shared/storage';
import type { ExtensionSettings } from '@shared/types';

type OptionsStorage = {
  getSettings(): Promise<ExtensionSettings>;
  updateSettings(settings: Partial<ExtensionSettings>): Promise<unknown>;
};

function readCheckbox(form: HTMLFormElement, name: keyof ExtensionSettings) {
  return (form.elements.namedItem(name) as HTMLInputElement).checked;
}

export async function initializeOptionsPage(documentRef: Document, storage: OptionsStorage) {
  const form = documentRef.querySelector<HTMLFormElement>('#options-form');
  if (!form) {
    return;
  }

  const status = documentRef.querySelector<HTMLElement>('#status');
  const settings = await storage.getSettings();

  (form.elements.namedItem('defaultProvider') as HTMLSelectElement).value = settings.defaultProvider;
  (form.elements.namedItem('summaryStyle') as HTMLSelectElement).value = settings.summaryStyle;
  (form.elements.namedItem('preferredLanguage') as HTMLInputElement).value = settings.preferredLanguage;
  (form.elements.namedItem('autoSubmit') as HTMLInputElement).checked = settings.autoSubmit;
  (form.elements.namedItem('includeMetadata') as HTMLInputElement).checked = settings.includeMetadata;
  (form.elements.namedItem('reuseProviderTab') as HTMLInputElement).checked = settings.reuseProviderTab;
  (form.elements.namedItem('allowFallbackWithoutTranscript') as HTMLInputElement).checked =
    settings.allowFallbackWithoutTranscript;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const nextSettings = {
      defaultProvider: (form.elements.namedItem('defaultProvider') as HTMLSelectElement)
        .value as ExtensionSettings['defaultProvider'],
      summaryStyle: (form.elements.namedItem('summaryStyle') as HTMLSelectElement)
        .value as ExtensionSettings['summaryStyle'],
      preferredLanguage: (form.elements.namedItem('preferredLanguage') as HTMLInputElement).value.trim(),
      autoSubmit: readCheckbox(form, 'autoSubmit'),
      includeMetadata: readCheckbox(form, 'includeMetadata'),
      reuseProviderTab: readCheckbox(form, 'reuseProviderTab'),
      allowFallbackWithoutTranscript: readCheckbox(form, 'allowFallbackWithoutTranscript')
    };

    if (status) {
      status.textContent = 'Saved';
    }

    await storage.updateSettings(nextSettings);
  });
}

if (typeof chrome !== 'undefined' && document.readyState !== 'loading') {
  void initializeOptionsPage(document, new ExtensionState(chrome.storage.local));
} else if (typeof chrome !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    void initializeOptionsPage(document, new ExtensionState(chrome.storage.local));
  });
}
