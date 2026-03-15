export interface SummaryButtonRefs {
  container: HTMLDivElement;
  button: HTMLButtonElement;
  menu: HTMLDivElement;
  providerButtons: Record<'chatgpt' | 'gemini' | 'claude', HTMLButtonElement>;
}

export function ensureSummaryButton(root: ShadowRoot): SummaryButtonRefs {
  const existing = root.querySelector<HTMLDivElement>('.yt-summary-root');
  const existingButton = root.querySelector<HTMLButtonElement>('.yt-summary-button');

  if (existing && existingButton) {
    const existingMenu = root.querySelector<HTMLDivElement>('.yt-summary-menu');
    const providerButtons = {
      chatgpt: root.querySelector<HTMLButtonElement>('[data-provider="chatgpt"]'),
      gemini: root.querySelector<HTMLButtonElement>('[data-provider="gemini"]'),
      claude: root.querySelector<HTMLButtonElement>('[data-provider="claude"]')
    };

    if (existingMenu && providerButtons.chatgpt && providerButtons.gemini && providerButtons.claude) {
      return {
        container: existing,
        button: existingButton,
        menu: existingMenu,
        providerButtons: providerButtons as SummaryButtonRefs['providerButtons']
      };
    }

    existing.remove();
  }

  const container = document.createElement('div');
  container.className = 'yt-summary-root';

  const button = document.createElement('button');
  button.className = 'yt-summary-button';
  button.type = 'button';
  button.innerHTML = `
    <span class="yt-summary-icon" aria-hidden="true">✦</span>
    <span class="yt-summary-sr">Summarize Video</span>
  `;
  button.setAttribute('aria-label', 'Summarize Video');
  button.title = 'Summarize Video';

  const menu = document.createElement('div');
  menu.className = 'yt-summary-menu';
  menu.dataset.open = 'false';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Choose provider');

  const providerButtons = {
    chatgpt: createProviderButton('chatgpt', 'ChatGPT'),
    gemini: createProviderButton('gemini', 'Gemini'),
    claude: createProviderButton('claude', 'Claude')
  };

  menu.append(providerButtons.chatgpt, providerButtons.gemini, providerButtons.claude);
  container.append(button, menu);
  root.append(container);

  return { container, button, menu, providerButtons };
}

function createProviderButton(provider: 'chatgpt' | 'gemini' | 'claude', label: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'yt-summary-menu-item';
  button.dataset.provider = provider;
  button.setAttribute('role', 'menuitem');
  button.textContent = label;
  return button;
}
