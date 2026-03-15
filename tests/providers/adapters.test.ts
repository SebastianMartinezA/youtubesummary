import { describe, expect, it } from 'vitest';

import { getProviderAdapter } from '@providers/index';

describe('provider adapters', () => {
  it('finds the ChatGPT composer using semantic selectors first', () => {
    document.body.innerHTML = `
      <main>
        <form>
          <textarea id="prompt-textarea" placeholder="Message ChatGPT"></textarea>
          <button aria-label="Send prompt"></button>
        </form>
      </main>
    `;

    const adapter = getProviderAdapter('chatgpt');
    const composer = adapter.findComposer(document);
    const submit = adapter.findSubmitButton(document);

    expect(composer?.id).toBe('prompt-textarea');
    expect(submit?.getAttribute('aria-label')).toBe('Send prompt');
  });

  it('falls back to generic contenteditable detection for Gemini', () => {
    document.body.innerHTML = `
      <div>
        <div role="textbox" contenteditable="true" aria-label="Enter a prompt"></div>
        <button type="button">Run</button>
      </div>
    `;

    const adapter = getProviderAdapter('gemini');
    const composer = adapter.findComposer(document);
    const submit = adapter.findSubmitButton(document);

    expect(composer?.getAttribute('role')).toBe('textbox');
    expect(submit?.textContent).toContain('Run');
  });

  it('uses visible actionable button heuristics for Claude', () => {
    document.body.innerHTML = `
      <div>
        <div contenteditable="true" data-testid="composer-input"></div>
        <button hidden>Send</button>
        <button data-testid="send-button">Send</button>
      </div>
    `;

    const adapter = getProviderAdapter('claude');

    expect(adapter.findComposer(document)?.getAttribute('data-testid')).toBe('composer-input');
    expect(adapter.findSubmitButton(document)?.getAttribute('data-testid')).toBe('send-button');
  });

  it('writes prompt text into textarea and contenteditable inputs', () => {
    document.body.innerHTML = `
      <textarea id="text-area"></textarea>
      <div id="editable" contenteditable="true"></div>
    `;

    const adapter = getProviderAdapter('chatgpt');
    const textarea = document.querySelector('#text-area') as HTMLTextAreaElement;
    const contentEditable = document.querySelector('#editable') as HTMLDivElement;

    adapter.writePrompt(textarea, 'Textarea prompt');
    adapter.writePrompt(contentEditable, 'Editable prompt');

    expect(textarea.value).toBe('Textarea prompt');
    expect(contentEditable.textContent).toBe('Editable prompt');
  });
});
