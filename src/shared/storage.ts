import type { ExtensionSettings, PromptRecoveryState } from '@shared/types';
import { PROVIDER_IDS } from '@shared/providers';

const SETTINGS_KEY = 'extensionSettings';
const RECOVERY_KEY = 'promptRecoveryState';
export const RECOVERY_STATE_SEPARATOR = '::';

const FALLBACK_LANGUAGE_NAMES: Record<string, string> = {
  ar: 'Arabic',
  de: 'German',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  hi: 'Hindi',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  pt: 'Portuguese',
  ru: 'Russian',
  zh: 'Chinese'
};

export function resolvePreferredLanguageFromLocale(locale = globalThis.navigator?.language): string {
  const normalizedLocale = locale?.trim() || 'en';
  const languageCode = getLanguageCode(normalizedLocale);

  if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    try {
      const displayName = new Intl.DisplayNames(['en'], { type: 'language' }).of(languageCode);
      if (displayName) {
        const normalizedDisplayName = displayName.charAt(0).toUpperCase() + displayName.slice(1);
        return normalizedDisplayName;
      }
    } catch {
      // Fall back to the static map below.
    }
  }

  return FALLBACK_LANGUAGE_NAMES[languageCode] ?? normalizedLocale;
}

export function buildDefaultSettings(): ExtensionSettings {
  return {
    defaultProvider: 'chatgpt',
    autoSubmit: true,
    summaryStyle: 'concise',
    optionsTheme: 'system',
    includeMetadata: true,
    preferredLanguage: resolvePreferredLanguageFromLocale(),
    customPromptInstructions: '',
    menuProviders: ['chatgpt', 'gemini', 'claude'],
    reuseProviderTab: false,
    enableClickableTimestamps: false,
    enableExportCopyTools: false,
    enableQuickPromptPresets: false,
    enableKeyboardShortcut: false,
    enableCopyOnlyAction: false,
    devLogging: false
  };
}

export const DEFAULT_SETTINGS: ExtensionSettings = buildDefaultSettings();

type StorageShape = {
  [SETTINGS_KEY]?: unknown;
  [RECOVERY_KEY]?: unknown;
};

type RecoveryStateMap = Record<string, PromptRecoveryState>;

type StorageAreaLike = {
  get(keys?: string | string[] | Record<string, unknown>): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
};

const settingsKeys = Object.keys(DEFAULT_SETTINGS) as Array<keyof ExtensionSettings>;

function sanitizeSettings(value: unknown): ExtensionSettings {
  const defaultSettings = buildDefaultSettings();
  if (!value || typeof value !== 'object') {
    return defaultSettings;
  }

  const nextSettings = { ...defaultSettings };

  for (const key of settingsKeys) {
    const candidate = (value as Partial<ExtensionSettings>)[key];
    if (candidate === undefined) {
      continue;
    }

    if (key === 'menuProviders') {
      nextSettings.menuProviders = sanitizeMenuProviders(candidate, defaultSettings.menuProviders);
      continue;
    }

    nextSettings[key] = candidate as never;
  }

  return nextSettings;
}

function sanitizeMenuProviders(value: unknown, fallback: ExtensionSettings['menuProviders']) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const filtered = value.filter((providerId): providerId is ExtensionSettings['menuProviders'][number] => {
    return typeof providerId === 'string' && PROVIDER_IDS.includes(providerId as ExtensionSettings['menuProviders'][number]);
  });

  const unique = Array.from(new Set(filtered)).slice(0, 3);
  return unique.length > 0 ? unique : fallback;
}

function getLanguageCode(locale: string) {
  if (typeof Intl !== 'undefined' && 'Locale' in Intl) {
    try {
      return new Intl.Locale(locale).language;
    } catch {
      // Fall back to string parsing below.
    }
  }

  return locale.split(/[-_]/)[0]?.toLowerCase() || 'en';
}

function sanitizeRecoveryStateMap(value: unknown): RecoveryStateMap {
  if (!value || typeof value !== 'object') {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([, entry]) => entry && typeof entry === 'object')
  ) as RecoveryStateMap;
}

export function buildRecoveryStateKey(recoveryState: Pick<PromptRecoveryState, 'provider' | 'sourceUrl'>): string {
  return `${recoveryState.provider}${RECOVERY_STATE_SEPARATOR}${recoveryState.sourceUrl}`;
}

export class ExtensionState {
  constructor(private readonly storageArea: StorageAreaLike) {}

  async getSettings(): Promise<ExtensionSettings> {
    const stored = (await this.storageArea.get(SETTINGS_KEY)) as StorageShape;
    return sanitizeSettings(stored[SETTINGS_KEY]);
  }

  async updateSettings(settings: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
    const currentSettings = await this.getSettings();
    const nextSettings = sanitizeSettings({
      ...currentSettings,
      ...settings
    });
    await this.storageArea.set({ [SETTINGS_KEY]: nextSettings });
    return nextSettings;
  }

  async getRecoveryState(
    lookup?: Pick<PromptRecoveryState, 'provider' | 'sourceUrl'>
  ): Promise<PromptRecoveryState | null> {
    const stored = (await this.storageArea.get(RECOVERY_KEY)) as StorageShape;
    const recoveryStateMap = sanitizeRecoveryStateMap(stored[RECOVERY_KEY]);

    if (lookup) {
      return recoveryStateMap[buildRecoveryStateKey(lookup)] ?? null;
    }

    const first = Object.values(recoveryStateMap)[0];
    if (!first) {
      return null;
    }

    return { ...first };
  }

  async getRecoveryStates(): Promise<RecoveryStateMap> {
    const stored = (await this.storageArea.get(RECOVERY_KEY)) as StorageShape;
    return sanitizeRecoveryStateMap(stored[RECOVERY_KEY]);
  }

  async saveRecoveryState(recoveryState: PromptRecoveryState): Promise<void> {
    const current = await this.getRecoveryStates();
    current[buildRecoveryStateKey(recoveryState)] = { ...recoveryState };
    await this.storageArea.set({
      [RECOVERY_KEY]: current
    });
  }

  async clearRecoveryState(lookup?: Pick<PromptRecoveryState, 'provider' | 'sourceUrl'>): Promise<void> {
    if (!lookup) {
      await this.storageArea.remove(RECOVERY_KEY);
      return;
    }

    const current = await this.getRecoveryStates();
    delete current[buildRecoveryStateKey(lookup)];
    await this.storageArea.set({ [RECOVERY_KEY]: current });
  }
}
