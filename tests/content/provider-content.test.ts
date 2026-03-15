import { beforeEach, describe, expect, it } from 'vitest';

import {
  createProviderPingResponse,
  injectPromptWithAdapter,
  persistFailedInjection
} from '@content/provider-runtime';
import { getProviderAdapter } from '@providers/index';

describe('provider content injection', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('injects the prompt and auto-submits when enabled', async () => {
    document.body.innerHTML = `
      <textarea id="prompt-textarea"></textarea>
      <button aria-label="Send prompt"></button>
    `;

    const submitSpy = vi.spyOn(
      document.querySelector('button') as HTMLButtonElement,
      'click'
    );

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('chatgpt'),
      document,
      prompt: 'Summarize this video',
      autoSubmit: true
    });

    expect(result.ok).toBe(true);
    expect((document.querySelector('#prompt-textarea') as HTMLTextAreaElement).value).toBe(
      'Summarize this video'
    );
    expect(submitSpy).toHaveBeenCalled();
  });

  it('leaves the prompt prefilled without submitting when auto-submit is off', async () => {
    document.body.innerHTML = `
      <div role="textbox" contenteditable="true"></div>
      <button type="button">Run</button>
    `;

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('gemini'),
      document,
      prompt: 'Summarize this video',
      autoSubmit: false
    });

    expect(result.ok).toBe(true);
    expect(document.querySelector('[role="textbox"]')?.textContent).toBe('Summarize this video');
  });

  it('retries until delayed provider UI appears', async () => {
    setTimeout(() => {
      document.body.innerHTML = `
        <div contenteditable="true" data-testid="composer-input"></div>
        <button data-testid="send-button">Send</button>
      `;
    }, 50);

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('claude'),
      document,
      prompt: 'Delayed prompt',
      autoSubmit: true,
      retryDelaysMs: [10, 25, 60]
    });

    expect(result.ok).toBe(true);
    expect(document.querySelector('[data-testid="composer-input"]')?.textContent).toBe('Delayed prompt');
  });

  it('returns a recoverable failure when no composer is found', async () => {
    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('chatgpt'),
      document,
      prompt: 'Summarize this video',
      autoSubmit: true,
      retryDelaysMs: [1, 1]
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('composer-not-found');
    expect(result.shouldCopyToClipboard).toBe(true);
  });

  it('returns a recoverable failure when auto-submit is enabled but no submit button exists', async () => {
    document.body.innerHTML = `<textarea id="prompt-textarea"></textarea>`;

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('chatgpt'),
      document,
      prompt: 'Summarize this video',
      autoSubmit: true,
      retryDelaysMs: [1]
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('submit-not-found');
    expect(result.shouldCopyToClipboard).toBe(true);
  });

  it('persists recovery even when clipboard copy is unavailable', async () => {
    const saveRecoveryState = vi.fn(async () => undefined);

    const result = await persistFailedInjection(
      { saveRecoveryState },
      {
        provider: 'chatgpt',
        prompt: 'Recover this',
        sourceUrl: 'https://www.youtube.com/watch?v=abc',
        autoSubmit: true
      },
      async () => false
    );

    expect(saveRecoveryState).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'chatgpt',
        prompt: 'Recover this'
      })
    );
    expect(result.copiedToClipboard).toBe(false);
  });

  it('reports provider readiness through the ping message contract', async () => {
    document.body.innerHTML = `
      <textarea id="prompt-textarea"></textarea>
      <button aria-label="Send prompt"></button>
    `;

    expect(createProviderPingResponse('chatgpt', document, 'https://chatgpt.com/mock-chatgpt')).toEqual({
      provider: 'chatgpt',
      ready: true,
      pageState: 'ready'
    });
  });
});
