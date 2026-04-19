import type { PromptContext, ProviderId, SummaryStyle } from '@shared/types';
import type { ProviderPageState } from '@providers/types';

export interface SummarizePayload extends PromptContext {
  provider: ProviderId;
  summaryStyleOverride?: SummaryStyle;
}

export interface OpenProviderRequest {
  provider: ProviderId;
  prompt: string;
  sourceUrl: string;
  title?: string;
}

export interface ProviderInjectionRequest {
  provider: ProviderId;
  prompt: string;
  sourceUrl: string;
  autoSubmit: boolean;
}

export interface ProviderInjectMessage {
  type: 'provider:inject';
  payload: ProviderInjectionRequest;
}

export interface ProviderPingMessage {
  type: 'provider:ping';
  payload: {
    provider: ProviderId;
  };
}

export interface ProviderPingResponse {
  provider: ProviderId;
  ready: boolean;
  pageState: ProviderPageState;
}

export interface TriggerPrimaryActionMessage {
  type: 'youtube:trigger-primary-action';
}
