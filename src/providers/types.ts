import type { ProviderId } from '@shared/types';

export type ProviderPageState = 'ready' | 'loading' | 'unauthenticated' | 'unsupported';

export interface ProviderAdapter {
  id: ProviderId;
  targetUrl: string;
  detectPageState(document: Document, url?: URL): ProviderPageState;
  findComposer(document: Document): HTMLElement | null;
  findSubmitButton(document: Document): HTMLElement | null;
  writePrompt(element: HTMLElement, prompt: string): void;
  submitWithKeyboard?(element: HTMLElement): boolean;
}

export interface ProviderInjectionResult {
  ok: boolean;
  reason: 'composer-not-found' | 'submit-not-found' | null;
  shouldCopyToClipboard: boolean;
}
