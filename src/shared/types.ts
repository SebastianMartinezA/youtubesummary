export type ProviderId = 'chatgpt' | 'claude' | 'gemini';
export type SummaryProvider = ProviderId;
export type SummaryStyle = 'concise' | 'detailed' | 'bullets';

export interface ExtensionSettings {
  defaultProvider: ProviderId;
  autoSubmit: boolean;
  summaryStyle: SummaryStyle;
  includeMetadata: boolean;
  preferredLanguage: string;
  reuseProviderTab: boolean;
  allowFallbackWithoutTranscript: boolean;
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
