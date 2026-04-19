import type { SummaryUiStrings } from '@shared/i18n';

export interface SummaryButtonRefs {
  container: HTMLDivElement;
  button: HTMLButtonElement;
  tooltip: HTMLDivElement;
  menu: HTMLDivElement;
}

export function ensureSummaryButton(root: ShadowRoot, strings: SummaryUiStrings): SummaryButtonRefs {
  const existing = root.querySelector<HTMLDivElement>('.yt-summary-root');
  const existingButton = root.querySelector<HTMLButtonElement>('.yt-summary-button');
  const existingTooltip = root.querySelector<HTMLDivElement>('.yt-summary-tooltip');
  const existingMenu = root.querySelector<HTMLDivElement>('.yt-summary-menu');

  if (existing && existingButton && existingTooltip && existingMenu) {
    syncButtonStrings(existingButton, existingTooltip, existingMenu, strings);
    return {
      container: existing,
      button: existingButton,
      tooltip: existingTooltip,
      menu: existingMenu
    };
  }

  existing?.remove();

  const container = document.createElement('div');
  container.className = 'yt-summary-root';

  const button = document.createElement('button');
  button.className = 'yt-summary-button';
  button.type = 'button';
  button.innerHTML = `
    <span class="yt-summary-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
        <path
          d="M12 3.75l1.33 3.92 3.92 1.33-3.92 1.33L12 14.25l-1.33-3.92-3.92-1.33 3.92-1.33L12 3.75Z"
          fill="currentColor"
        />
        <path d="M18.25 13.75l.75 2.25 2.25.75-2.25.75-.75 2.25-.75-2.25-2.25-.75 2.25-.75.75-2.25Z" fill="currentColor" />
        <path d="M6 14.5l.56 1.69 1.69.56-1.69.56L6 19l-.56-1.69-1.69-.56 1.69-.56L6 14.5Z" fill="currentColor" />
      </svg>
    </span>
    <span class="yt-summary-sr"></span>
  `;

  const tooltip = document.createElement('div');
  tooltip.className = 'yt-summary-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.innerHTML = '<div class="yt-summary-tooltip-text"></div>';

  const menu = document.createElement('div');
  menu.className = 'yt-summary-menu';
  menu.dataset.open = 'false';
  menu.setAttribute('role', 'menu');

  syncButtonStrings(button, tooltip, menu, strings);
  container.append(button, tooltip, menu);
  root.append(container);

  return { container, button, tooltip, menu };
}

function syncButtonStrings(
  button: HTMLButtonElement,
  tooltip: HTMLDivElement,
  menu: HTMLDivElement,
  strings: SummaryUiStrings
) {
  const srText = button.querySelector<HTMLElement>('.yt-summary-sr');
  if (srText) {
    srText.textContent = strings.summarizeVideo;
  }

  button.setAttribute('aria-label', strings.summarizeVideo);
  button.title = strings.summarizeVideo;
  const tooltipText = tooltip.querySelector<HTMLElement>('.yt-summary-tooltip-text');
  if (tooltipText) {
    tooltipText.textContent = strings.summarizeVideo;
  } else {
    tooltip.textContent = strings.summarizeVideo;
  }
  menu.setAttribute('aria-label', strings.chooseProvider);
}
