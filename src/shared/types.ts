export type ProviderId = 'chatgpt' | 'claude' | 'gemini' | 'deepseek' | 'grok' | 'kimi' | 'zai';
export type SummaryProvider = ProviderId;
export type SummaryStyle = 'super_concise' | 'concise' | 'detailed' | 'bullets' | 'custom';
export type OptionsTheme = 'system' | 'light' | 'dark';

export interface ExtensionSettings {
  defaultProvider: ProviderId;
  autoSubmit: boolean;
  summaryStyle: SummaryStyle;
  optionsTheme: OptionsTheme;
  includeMetadata: boolean;
  preferredLanguage: string;
  customPromptInstructions: string;
  menuProviders: ProviderId[];
  reuseProviderTab: boolean;
  enableClickableTimestamps: boolean;
  enableExportCopyTools: boolean;
  enableQuickPromptPresets: boolean;
  enableKeyboardShortcut: boolean;
  enableCopyOnlyAction: boolean;
  devLogging: boolean;
}

export interface PromptRecoveryState {
  provider: ProviderId;
  sourceUrl: string;
  prompt: string;
  createdAt: number;
  title?: string;
}

export interface PromptContext {
  title: string;
  channelName: string;
  url: string;
  transcriptLanguage?: string | undefined;
  transcriptText: string;
  transcriptWasFallback: boolean;
}
