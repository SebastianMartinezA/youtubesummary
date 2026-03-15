import { getProviderAdapter } from '@providers/index';
import { ExtensionState } from '@shared/storage';
import type { ProviderInjectionRequest } from '@shared/messages';
import type { ProviderId } from '@shared/types';
import type { ProviderAdapter, ProviderInjectionResult } from '@providers/types';
import type { ProviderPingResponse } from '@shared/messages';

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function injectPromptWithAdapter(options: {
  adapter: ProviderAdapter;
  document: Document;
  prompt: string;
  autoSubmit: boolean;
  retryDelaysMs?: number[];
  submitRetryDelaysMs?: number[];
}): Promise<ProviderInjectionResult> {
  const retryDelaysMs = options.retryDelaysMs ?? [80, 180, 320, 550];
  const submitRetryDelaysMs = options.submitRetryDelaysMs ?? [60, 120, 220, 380, 600];

  for (const delayMs of [0, ...retryDelaysMs]) {
    if (delayMs > 0) {
      await delay(delayMs);
    }

    const composer = options.adapter.findComposer(options.document);
    if (!composer) {
      continue;
    }

    options.adapter.writePrompt(composer, options.prompt);
    if (options.adapter.id === 'gemini') {
      await delay(180);
    }

    if (options.autoSubmit) {
      const submitted = await submitPrompt(options.adapter, options.document, composer, submitRetryDelaysMs);
      if (submitted) {
        return { ok: true, reason: null, shouldCopyToClipboard: false };
      }

      return {
        ok: false,
        reason: 'submit-not-found',
        shouldCopyToClipboard: true
      };
    } else {
      return { ok: true, reason: null, shouldCopyToClipboard: false };
    }
  }

  return {
    ok: false,
    reason: 'composer-not-found',
    shouldCopyToClipboard: true
  };
}

async function submitPrompt(
  adapter: ProviderAdapter,
  document: Document,
  composer: HTMLElement,
  retryDelaysMs: number[]
) {
  for (const delayMs of [0, ...retryDelaysMs]) {
    if (delayMs > 0) {
      await delay(delayMs);
    }

    const submitButton = adapter.findSubmitButton(document);
    if (submitButton) {
      if (typeof PointerEvent !== 'undefined') {
        submitButton.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      }
      submitButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      submitButton.click();
      submitButton.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      if (typeof PointerEvent !== 'undefined') {
        submitButton.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      }
      return true;
    }
  }

  return adapter.submitWithKeyboard?.(composer) ?? false;
}

async function copyPrompt(prompt: string) {
  if (!navigator.clipboard?.writeText) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(prompt);
    return true;
  } catch {
    return false;
  }
}

export async function persistFailedInjection(
  storage: Pick<ExtensionState, 'saveRecoveryState'>,
  request: ProviderInjectionRequest,
  copyPromptImpl: (prompt: string) => Promise<boolean> = copyPrompt
) {
  await storage.saveRecoveryState({
    provider: request.provider,
    sourceUrl: request.sourceUrl,
    prompt: request.prompt,
    createdAt: Date.now()
  });

  const copiedToClipboard = await copyPromptImpl(request.prompt);

  return {
    copiedToClipboard
  };
}

export async function handleInjectionRequest(request: ProviderInjectionRequest, document: Document) {
  const adapter = getProviderAdapter(request.provider);
  const result = await injectPromptWithAdapter({
    adapter,
    document,
    prompt: request.prompt,
    autoSubmit: request.autoSubmit
  });

  if (!result.ok) {
    const storage = new ExtensionState(chrome.storage.local);
    await persistFailedInjection(storage, request);
  }

  return result;
}

export function createProviderPingResponse(
  provider: ProviderId,
  document: Document,
  locationHref: string
): ProviderPingResponse {
  const adapter = getProviderAdapter(provider);
  const pageState = adapter.detectPageState(document, new URL(locationHref));
  return {
    provider,
    ready: pageState === 'ready',
    pageState
  };
}
