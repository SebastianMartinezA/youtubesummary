import type { ExtensionSettings, PromptRecoveryState } from '@shared/types';

const SETTINGS_KEY = 'extensionSettings';
const RECOVERY_KEY = 'promptRecoveryState';
export const RECOVERY_STATE_SEPARATOR = '::';

export const DEFAULT_SETTINGS: ExtensionSettings = {
  defaultProvider: 'chatgpt',
  autoSubmit: true,
  summaryStyle: 'concise',
  includeMetadata: true,
  preferredLanguage: 'English',
  reuseProviderTab: true,
  allowFallbackWithoutTranscript: false,
  devLogging: false
};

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
  if (!value || typeof value !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const nextSettings = { ...DEFAULT_SETTINGS };

  for (const key of settingsKeys) {
    const candidate = (value as Partial<ExtensionSettings>)[key];
    if (candidate !== undefined) {
      nextSettings[key] = candidate as never;
    }
  }

  return nextSettings;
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
