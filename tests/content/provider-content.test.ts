import { beforeEach, describe, expect, it } from 'vitest';

import {
  createProviderPingResponse,
  injectPromptWithAdapter,
  persistFailedInjection
} from '@content/provider-runtime';
import { getProviderAdapter } from '@providers/index';

function serializeStructuredComposer(element: HTMLElement) {
  const blocks = Array.from(element.childNodes).map((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    }

    const htmlElement = node as HTMLElement;
    if (htmlElement.tagName === 'BR') {
      return '';
    }

    return htmlElement.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  });

  return blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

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

  it('preserves multiline formatting for contenteditable composers', async () => {
    document.body.innerHTML = `
      <div role="textbox" contenteditable="true"></div>
      <button aria-label="Send prompt"></button>
    `;

    const composer = document.querySelector('[role="textbox"]') as HTMLDivElement;
    const execCommandMock = vi.fn((command: string, _showUi: boolean, value?: string) => {
      if (command === 'insertText' && typeof value === 'string') {
        composer.textContent = value.replace(/\n/g, '');
      }

      return true;
    });

    Object.defineProperty(document, 'execCommand', {
      value: execCommandMock,
      configurable: true
    });

    const prompt = [
      'Summarize the YouTube video using the available context.',
      'Video metadata',
      'Video title: Inside Syria',
      'Transcript',
      'Line one.',
      'Line two.'
    ].join('\n\n');

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('chatgpt'),
      document,
      prompt,
      autoSubmit: false
    });

    expect(result.ok).toBe(true);
    expect(serializeStructuredComposer(composer)).toBe(prompt);
    expect(execCommandMock).not.toHaveBeenCalledWith('insertText', false, prompt);
  });

  it('writes multiline prompts as structured blocks so rich composers preserve spacing', async () => {
    document.body.innerHTML = `
      <div role="textbox" contenteditable="true"></div>
      <button aria-label="Send prompt"></button>
    `;

    const composer = document.querySelector('[role="textbox"]') as HTMLDivElement;
    const prompt = [
      'Summarize the YouTube video using the available context.',
      '',
      'Video metadata',
      'Video title: 12 days working on Wolf Rock Lighthouse',
      'Channel: keeping_a_lighthouse',
      '',
      'Transcript',
      "In this video, I'm not going to be on a lovely secluded island."
    ].join('\n');

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('claude'),
      document,
      prompt,
      autoSubmit: false
    });

    expect(result.ok).toBe(true);
    expect(composer.querySelectorAll('p, div')).not.toHaveLength(0);
    expect(serializeStructuredComposer(composer)).toBe(prompt);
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

  it('uses the keyboard fallback for DeepSeek when no submit button is detectable', async () => {
    document.body.innerHTML = `<textarea id="prompt-textarea"></textarea>`;

    const composer = document.querySelector('#prompt-textarea') as HTMLTextAreaElement;
    const keydownSpy = vi.fn();
    composer.addEventListener('keydown', keydownSpy);

    const result = await injectPromptWithAdapter({
      adapter: getProviderAdapter('deepseek'),
      document,
      prompt: 'Summarize this video',
      autoSubmit: true,
      retryDelaysMs: [1]
    });

    expect(result.ok).toBe(true);
    expect(composer.value).toBe('Summarize this video');
    expect(keydownSpy).toHaveBeenCalled();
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

  it('supports the additional provider adapters through the ping contract', async () => {
    document.body.innerHTML = `
      <textarea></textarea>
      <button aria-label="Send prompt"></button>
    `;

    expect(createProviderPingResponse('deepseek', document, 'https://chat.deepseek.com/')).toEqual({
      provider: 'deepseek',
      ready: true,
      pageState: 'ready'
    });
    expect(createProviderPingResponse('grok', document, 'https://grok.com/')).toEqual({
      provider: 'grok',
      ready: true,
      pageState: 'ready'
    });
    expect(createProviderPingResponse('kimi', document, 'https://www.kimi.com/')).toEqual({
      provider: 'kimi',
      ready: true,
      pageState: 'ready'
    });
    expect(createProviderPingResponse('zai', document, 'https://chat.z.ai/')).toEqual({
      provider: 'zai',
      ready: true,
      pageState: 'ready'
    });
  });
});
