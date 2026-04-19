import type { ProviderId } from '@shared/types';

import type { ProviderAdapter } from './types';

const composerSelectorSets: Record<ProviderId, string[]> = {
  chatgpt: [
    'textarea#prompt-textarea',
    '[role="textbox"][contenteditable="true"]',
    'textarea[placeholder*="Message"]',
    'textarea',
    '[data-testid="composer-input"]',
    '[contenteditable="true"]'
  ],
  gemini: [
    '.ql-editor[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    '[contenteditable="true"][aria-label*="prompt" i]',
    '[role="textbox"][contenteditable="true"]',
    'textarea',
    '[contenteditable="true"]'
  ],
  claude: [
    '[data-testid="composer-input"]',
    '[role="textbox"][contenteditable="true"]',
    'textarea',
    '[contenteditable="true"]'
  ],
  deepseek: [
    'textarea',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]',
    '.ql-editor[contenteditable="true"]'
  ],
  grok: [
    'textarea',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]'
  ],
  kimi: [
    '.chat-input-editor[contenteditable="true"]',
    'textarea',
    '.ql-editor[contenteditable="true"]',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]'
  ],
  zai: [
    '.chat-input-editor[contenteditable="true"]',
    'div[aria-label*="Send Message" i] ~ [role="textbox"][contenteditable="true"]',
    'textarea',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]'
  ]
};

const submitSelectorSets: Record<ProviderId, string[]> = {
  chatgpt: [
    'button[aria-label*="Send" i]',
    'button[data-testid="send-button"]',
    '#composer-submit-button',
    'button[type="submit"]',
    'button[title*="Send" i]'
  ],
  gemini: [
    'button[aria-label*="Send" i]',
    'button[aria-label*="Enviar" i]',
    'button[aria-label*="Envoyer" i]',
    'button[type="submit"]',
    'button[title*="Send" i]',
    'button[data-testid*="send"]'
  ],
  claude: [
    'button[data-testid="send-button"]',
    'button[aria-label*="Send" i]',
    'button[type="submit"]',
    'button[title*="Send" i]'
  ],
  deepseek: [
    'button[aria-label*="Send" i]',
    'button[aria-label*="发送" i]',
    'button[title*="Send" i]',
    'button[type="submit"]',
    'button[data-testid*="send"]'
  ],
  grok: [
    'button[aria-label*="Send" i]',
    'button[title*="Send" i]',
    'button[type="submit"]',
    'button[data-testid*="send"]'
  ],
  kimi: [
    'button[aria-label*="Send" i]',
    'button[aria-label*="发送" i]',
    'button[title*="Send" i]',
    'button[type="submit"]',
    'button[data-testid*="send"]'
  ],
  zai: [
    '[aria-label*="Send Message" i] button',
    'button[aria-label*="Send" i]',
    'button[aria-label*="发送" i]',
    'button[title*="Send" i]',
    'button[type="submit"]',
    'button[data-testid*="send"]'
  ]
};

const providerUrls: Record<ProviderId, string> = {
  chatgpt: 'https://chatgpt.com/',
  gemini: 'https://gemini.google.com/app',
  claude: 'https://claude.ai/new',
  deepseek: 'https://chat.deepseek.com/',
  grok: 'https://grok.com/',
  kimi: 'https://www.kimi.com/',
  zai: 'https://chat.z.ai/'
};

function buildAdapter(provider: ProviderId): ProviderAdapter {
  return {
    id: provider,
    targetUrl: providerUrls[provider],
    detectPageState(document, url = new URL(window.location.href)) {
      if (provider === 'claude' && url.pathname.startsWith('/login')) {
        return 'unauthenticated';
      }

      if (provider === 'gemini' && !url.pathname.startsWith('/app')) {
        return 'loading';
      }

       if (
        (provider === 'deepseek' && /login|sign[_-]?in/i.test(url.pathname)) ||
        (provider === 'grok' && /login|sign[_-]?in/i.test(url.pathname)) ||
        (provider === 'kimi' && /login|sign[_-]?in/i.test(url.pathname)) ||
        (provider === 'zai' && /login|sign[_-]?in|auth/i.test(url.pathname))
      ) {
        return 'unauthenticated';
      }

      if (findFirstMatchingElement(document, composerSelectorSets[provider])) {
        return 'ready';
      }

      return 'loading';
    },
    findComposer(document) {
      return findFirstMatchingElement(document, composerSelectorSets[provider]);
    },
    findSubmitButton(document) {
      return findFirstVisibleButton(document, submitSelectorSets[provider]);
    },
    writePrompt(element, prompt) {
      if (element instanceof HTMLTextAreaElement) {
        writeTextareaPrompt(element, prompt);
        return;
      }

      writeContentEditablePrompt(element, prompt, provider);

      // Special kick for Gemini to enable the send button
      if (provider === 'gemini') {
        element.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ' ' }));
      }
    },
    submitWithKeyboard(element) {
      if (provider === 'gemini' || provider === 'deepseek' || provider === 'kimi' || provider === 'zai') {
        return submitComposerWithKeyboard(provider, element);
      }
      return false;
    }
  };
}

const adapters = {
  chatgpt: buildAdapter('chatgpt'),
  gemini: buildAdapter('gemini'),
  claude: buildAdapter('claude'),
  deepseek: buildAdapter('deepseek'),
  grok: buildAdapter('grok'),
  kimi: buildAdapter('kimi'),
  zai: buildAdapter('zai')
} satisfies Record<ProviderId, ProviderAdapter>;

export function getProviderAdapter(provider: ProviderId): ProviderAdapter {
  return adapters[provider];
}

function findFirstMatchingElement(document: Document, selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const element = document.querySelector<HTMLElement>(selector);
    if (element && isActionableElement(element)) {
      return element;
    }
  }

  return null;
}

function findFirstVisibleButton(document: Document, selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    for (const button of document.querySelectorAll<HTMLElement>(selector)) {
      if (isActionableButton(button)) {
        return button;
      }
    }
  }

  for (const button of document.querySelectorAll<HTMLElement>('button, [role="button"]')) {
    if (!isActionableButton(button)) {
      continue;
    }

    const semanticLabel = [
      button.getAttribute('aria-label'),
      button.getAttribute('title'),
      button.getAttribute('data-testid'),
      button.textContent
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (/(send|submit|run|enviar|envoi|publicar)/i.test(semanticLabel)) {
      return button;
    }
  }

  return null;
}

function isVisible(element: HTMLElement): boolean {
  return !element.hidden && element.getAttribute('aria-hidden') !== 'true' && element.style.display !== 'none';
}

function isActionableElement(element: HTMLElement): boolean {
  return isVisible(element) && !element.hasAttribute('disabled');
}

function isActionableButton(button: HTMLElement): boolean {
  return (
    isVisible(button) &&
    !button.hasAttribute('disabled') &&
    button.getAttribute('aria-disabled') !== 'true'
  );
}

function writeTextareaPrompt(element: HTMLTextAreaElement, prompt: string) {
  const prototype = Object.getPrototypeOf(element) as HTMLTextAreaElement;
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
  descriptor?.set?.call(element, prompt);
  element.focus();
  dispatchEditorEvents(element, prompt);
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

function writeContentEditablePrompt(element: HTMLElement, prompt: string, provider: ProviderId) {
  if (provider === 'gemini') {
    writeGeminiContentEditablePrompt(element, prompt);
    return;
  }

  if (prompt.includes('\n')) {
    writeMultilineContentEditablePrompt(element, prompt);
    return;
  }

  element.focus();

  const selection = element.ownerDocument.getSelection();
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  selection?.removeAllRanges();
  selection?.addRange(range);

  dispatchBeforeInputEvent(element, prompt);

  let insertedSuccessfully = false;
  if (prompt.length < 15000 && typeof element.ownerDocument.execCommand === 'function') {
    try {
      element.ownerDocument.execCommand('selectAll', false);
      insertedSuccessfully = element.ownerDocument.execCommand('insertText', false, prompt);
    } catch {
      insertedSuccessfully = false;
    }
  }

  // Fallback or validation: if execCommand failed or text is too long, set content directly.
  // Note: we check if the content actually matches what we expected to detect silent truncation.
  if (!insertedSuccessfully || (element.textContent?.length ?? 0) < prompt.length * 0.9) {
    if ('innerText' in element && typeof element.innerText === 'string') {
      element.innerText = prompt;
    } else {
      element.textContent = prompt;
    }
  }

  dispatchEditorEvents(element, prompt);
}

function writeMultilineContentEditablePrompt(element: HTMLElement, prompt: string) {
  element.focus();
  clearEditableContent(element);
  selectAllEditableContent(element);
  dispatchBeforeInputEvent(element, prompt, 'insertFromPaste');
  element.replaceChildren(buildStructuredPromptFragment(element.ownerDocument, prompt));

  moveCaretToEnd(element);
  dispatchEditorEvents(element, prompt, 'insertFromPaste');
}

function writeGeminiContentEditablePrompt(element: HTMLElement, prompt: string) {
  element.focus();
  clearEditableContent(element);
  selectAllEditableContent(element);
  dispatchBeforeInputEvent(element, prompt, 'insertFromPaste');

  if ('innerText' in element && typeof element.innerText === 'string') {
    element.innerText = prompt;
  } else {
    element.textContent = prompt;
  }

  moveCaretToEnd(element);
  dispatchEditorEvents(element, prompt, 'insertFromPaste');
}

function clearEditableContent(element: HTMLElement) {
  selectAllEditableContent(element);

  const commandApi = element.ownerDocument;
  if (typeof commandApi.execCommand === 'function') {
    try {
      const deleted = commandApi.execCommand('delete', false);
      if (deleted) {
        return true;
      }
    } catch {
      // Fall through to manual removal.
    }
  }

  element.textContent = '';
  return true;
}

function selectAllEditableContent(element: HTMLElement) {
  const selection = element.ownerDocument.getSelection();
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function moveCaretToEnd(element: HTMLElement) {
  const selection = element.ownerDocument.getSelection();
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function buildStructuredPromptFragment(documentRef: Document, prompt: string) {
  const fragment = documentRef.createDocumentFragment();
  const lines = prompt.split('\n');

  for (const line of lines) {
    const block = documentRef.createElement('p');
    if (line.length > 0) {
      block.textContent = line;
    } else {
      block.append(documentRef.createElement('br'));
    }
    fragment.append(block);
  }

  return fragment;
}

function dispatchBeforeInputEvent(
  element: HTMLElement,
  prompt: string,
  inputType: 'insertText' | 'insertFromPaste' | 'insertReplacementText' = 'insertText'
) {
  if (typeof InputEvent === 'undefined') {
    return;
  }

  element.dispatchEvent(
    new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      data: prompt,
      inputType
    })
  );
}

function dispatchEditorEvents(
  element: HTMLElement,
  prompt: string,
  inputType: 'insertText' | 'insertFromPaste' | 'insertReplacementText' = 'insertText'
) {
  if (typeof InputEvent !== 'undefined') {
    element.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        data: prompt,
        inputType
      })
    );
  } else {
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function submitComposerWithKeyboard(provider: ProviderId, element: HTMLElement) {
  element.focus();

  const keyboardStrategies = provider === 'gemini'
    ? [
        { key: 'Enter', metaKey: true },
        { key: 'Enter', ctrlKey: true },
        { key: 'Enter' }
      ]
    : [
        { key: 'Enter' },
        { key: 'Enter', metaKey: true },
        { key: 'Enter', ctrlKey: true }
      ];

  for (const strategy of keyboardStrategies) {
    dispatchSubmitShortcut(element, strategy);
  }

  return true;
}

function dispatchSubmitShortcut(
  element: HTMLElement,
  modifiers: { key: string; metaKey?: boolean; ctrlKey?: boolean }
) {
  const events = ['keydown', 'keypress', 'keyup'] as const;

  for (const type of events) {
    const event = new KeyboardEvent(type, {
      bubbles: true,
      cancelable: true,
      key: modifiers.key,
      code: modifiers.key,
      metaKey: modifiers.metaKey ?? false,
      ctrlKey: modifiers.ctrlKey ?? false
    });

    element.dispatchEvent(event);
  }

  return true;
}
