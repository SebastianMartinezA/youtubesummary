import { ExtensionState } from '@shared/storage';
import { PROVIDER_IDS } from '@shared/providers';
import type { ExtensionSettings } from '@shared/types';
import { isCommonLanguage, OTHER_LANGUAGE_VALUE } from '@shared/languages';

type OptionsStorage = {
  getSettings(): Promise<ExtensionSettings>;
  updateSettings(settings: Partial<ExtensionSettings>): Promise<unknown>;
};

function readCheckbox(form: HTMLFormElement, name: keyof ExtensionSettings) {
  return (form.elements.namedItem(name) as HTMLInputElement).checked;
}

function syncMenuProviderInputs(form: HTMLFormElement, menuProviders: ExtensionSettings['menuProviders']) {
  const selectedProviders = new Set(menuProviders);
  for (const input of form.querySelectorAll<HTMLInputElement>('input[name="menuProviders"]')) {
    input.checked = selectedProviders.has(input.value as ExtensionSettings['menuProviders'][number]);
  }

  syncMenuProviderLimit(form);
}

function syncMenuProviderLimit(form: HTMLFormElement) {
  const menuProviderInputs = Array.from(
    form.querySelectorAll<HTMLInputElement>('input[name="menuProviders"]')
  );
  const checkedCount = menuProviderInputs.filter((input) => input.checked).length;
  const atLimit = checkedCount >= 3;

  for (const input of menuProviderInputs) {
    const shouldDisable = atLimit && !input.checked;
    input.disabled = shouldDisable;
    const row = input.closest<HTMLElement>('label.checkbox-row');
    if (row) {
      row.dataset.disabled = String(shouldDisable);
    }
  }
}

function syncAdvancedFeatureInputs(form: HTMLFormElement, settings: ExtensionSettings) {
  (
    [
      'enableClickableTimestamps',
      'enableExportCopyTools',
      'enableQuickPromptPresets',
      'enableKeyboardShortcut',
      'enableCopyOnlyAction'
    ] as const
  ).forEach((name) => {
    const input = form.elements.namedItem(name) as HTMLInputElement | null;
    if (input) {
      input.checked = settings[name];
    }
  });

  syncExportCopyDependency(form);
}

function syncLanguageInputs(form: HTMLFormElement, preferredLanguage: string) {
  const preset = form.elements.namedItem('preferredLanguagePreset') as HTMLSelectElement;
  const custom = form.elements.namedItem('preferredLanguageCustom') as HTMLInputElement;
  const normalizedLanguage = preferredLanguage.trim();

  if (isCommonLanguage(normalizedLanguage)) {
    preset.value = normalizedLanguage;
    custom.value = '';
    custom.hidden = true;
    custom.disabled = true;
    return;
  }

  preset.value = OTHER_LANGUAGE_VALUE;
  custom.value = normalizedLanguage === OTHER_LANGUAGE_VALUE ? '' : normalizedLanguage;
  custom.hidden = false;
  custom.disabled = false;
}

function syncCustomPromptInputs(form: HTMLFormElement, summaryStyle: ExtensionSettings['summaryStyle'], value: string) {
  const customPrompt = form.elements.namedItem('customPromptInstructions') as HTMLTextAreaElement;
  const customPromptField = form.querySelector<HTMLElement>('[data-custom-prompt-field="true"]');
  const isCustom = summaryStyle === 'custom';

  if (customPromptField) {
    customPromptField.hidden = !isCustom;
  }
  customPrompt.hidden = !isCustom;
  customPrompt.disabled = !isCustom;
  customPrompt.value = value;
}

function syncThemeControl(documentRef: Document, theme: ExtensionSettings['optionsTheme']) {
  const input = documentRef.querySelector<HTMLInputElement>('[name="optionsTheme"]');
  if (input) {
    input.value = theme;
  }

  for (const option of documentRef.querySelectorAll<HTMLButtonElement>('[data-theme-option]')) {
    const selected = option.dataset.themeOption === theme;
    option.dataset.selected = String(selected);
    option.setAttribute('aria-checked', String(selected));
    option.tabIndex = selected ? 0 : -1;
  }
}

function resolveEffectiveTheme(theme: ExtensionSettings['optionsTheme']) {
  if (theme !== 'system') {
    return theme;
  }

  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  return 'light';
}

function applyOptionsTheme(documentRef: Document, theme: ExtensionSettings['optionsTheme']) {
  documentRef.body.dataset.theme = resolveEffectiveTheme(theme);
}

function syncExportCopyDependency(form: HTMLFormElement) {
  const exportTools = form.elements.namedItem('enableExportCopyTools') as HTMLInputElement | null;
  const timestamps = form.elements.namedItem('enableClickableTimestamps') as HTMLInputElement | null;
  const timestampOption = form.querySelector<HTMLElement>('[data-timestamp-option]');

  if (!exportTools || !timestamps) {
    return;
  }

  const enabled = exportTools.checked;
  timestamps.disabled = !enabled;
  if (!enabled) {
    timestamps.checked = false;
  }

  if (timestampOption) {
    timestampOption.dataset.disabled = String(!enabled);
  }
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
  syncThemeControl(documentRef, settings.optionsTheme);
  syncLanguageInputs(form, settings.preferredLanguage);
  syncCustomPromptInputs(form, settings.summaryStyle, settings.customPromptInstructions);
  syncMenuProviderInputs(form, settings.menuProviders);
  syncAdvancedFeatureInputs(form, settings);
  (form.elements.namedItem('autoSubmit') as HTMLInputElement).checked = settings.autoSubmit;
  (form.elements.namedItem('includeMetadata') as HTMLInputElement).checked = settings.includeMetadata;
  (form.elements.namedItem('reuseProviderTab') as HTMLInputElement).checked = settings.reuseProviderTab;
  applyOptionsTheme(documentRef, settings.optionsTheme);

  const languagePreset = form.elements.namedItem('preferredLanguagePreset') as HTMLSelectElement;
  languagePreset.addEventListener('change', () => {
    syncLanguageInputs(form, languagePreset.value);
  });

  const summaryStyle = form.elements.namedItem('summaryStyle') as HTMLSelectElement;
  summaryStyle.addEventListener('change', () => {
    const customPrompt = form.elements.namedItem('customPromptInstructions') as HTMLTextAreaElement;
    syncCustomPromptInputs(form, summaryStyle.value as ExtensionSettings['summaryStyle'], customPrompt.value);
  });

  const exportTools = form.elements.namedItem('enableExportCopyTools') as HTMLInputElement | null;
  exportTools?.addEventListener('change', () => {
    syncExportCopyDependency(form);
  });

  for (const input of form.querySelectorAll<HTMLInputElement>('input[name="menuProviders"]')) {
    input.addEventListener('change', () => {
      syncMenuProviderLimit(form);
      if (status) {
        status.textContent = '';
      }
    });
  }

  const optionsThemeInput = documentRef.querySelector<HTMLInputElement>('[name="optionsTheme"]');
  const themeControl = documentRef.querySelector<HTMLElement>('[data-theme-control="true"]');
  const setTheme = (theme: ExtensionSettings['optionsTheme']) => {
    syncThemeControl(documentRef, theme);
    applyOptionsTheme(documentRef, theme);
  };

  themeControl?.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-theme-option]');
    if (!target?.dataset.themeOption) {
      return;
    }

    setTheme(target.dataset.themeOption as ExtensionSettings['optionsTheme']);
  });

  themeControl?.addEventListener('keydown', (event) => {
    const options = Array.from(
      themeControl.querySelectorAll<HTMLButtonElement>('[data-theme-option]')
    );
    const currentIndex = options.findIndex((option) => option.dataset.selected === 'true');
    if (currentIndex === -1) {
      return;
    }

    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else {
      return;
    }

    event.preventDefault();
    const nextTheme = options[nextIndex]?.dataset.themeOption as ExtensionSettings['optionsTheme'] | undefined;
    if (!nextTheme) {
      return;
    }

    setTheme(nextTheme);
    options[nextIndex]?.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const customLanguage = (form.elements.namedItem('preferredLanguageCustom') as HTMLInputElement).value.trim();
    const customPrompt = (form.elements.namedItem('customPromptInstructions') as HTMLTextAreaElement).value.trim();
    const selectedMenuProviders = Array.from(
      form.querySelectorAll<HTMLInputElement>('input[name="menuProviders"]:checked')
    ).map((input) => input.value as ExtensionSettings['menuProviders'][number]);
    const fallbackLanguage =
      settings.preferredLanguage === OTHER_LANGUAGE_VALUE ? 'English' : settings.preferredLanguage;
    const selectedLanguage =
      languagePreset.value === OTHER_LANGUAGE_VALUE ? customLanguage || fallbackLanguage : languagePreset.value;
    const selectedSummaryStyle = summaryStyle.value as ExtensionSettings['summaryStyle'];

    if (selectedSummaryStyle === 'custom' && !customPrompt) {
      if (status) {
        status.textContent = 'Custom instructions are required.';
      }
      return;
    }

    if (selectedMenuProviders.length === 0 || selectedMenuProviders.length > 3) {
      if (status) {
        status.textContent = 'Choose up to 3 providers for the hold menu.';
      }
      return;
    }

    const nextSettings = {
      defaultProvider: (form.elements.namedItem('defaultProvider') as HTMLSelectElement)
        .value as ExtensionSettings['defaultProvider'],
      summaryStyle: selectedSummaryStyle,
      optionsTheme: (optionsThemeInput?.value ?? 'system') as ExtensionSettings['optionsTheme'],
      preferredLanguage: selectedLanguage,
      customPromptInstructions: selectedSummaryStyle === 'custom' ? customPrompt : settings.customPromptInstructions,
      menuProviders: selectedMenuProviders.filter((providerId) => PROVIDER_IDS.includes(providerId)),
      autoSubmit: readCheckbox(form, 'autoSubmit'),
      includeMetadata: readCheckbox(form, 'includeMetadata'),
      reuseProviderTab: readCheckbox(form, 'reuseProviderTab'),
      enableExportCopyTools: readCheckbox(form, 'enableExportCopyTools'),
      enableClickableTimestamps:
        readCheckbox(form, 'enableExportCopyTools') && readCheckbox(form, 'enableClickableTimestamps'),
      enableQuickPromptPresets: readCheckbox(form, 'enableQuickPromptPresets'),
      enableKeyboardShortcut: readCheckbox(form, 'enableKeyboardShortcut'),
      enableCopyOnlyAction: readCheckbox(form, 'enableCopyOnlyAction')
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
