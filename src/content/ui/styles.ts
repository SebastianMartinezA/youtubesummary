export function getUiStyles(): string {
  return `
    :host {
      all: initial;
    }

    .yt-summary-root {
      position: relative;
      display: inline-flex;
      align-items: stretch;
      height: 100%;
      font-family: Arial, sans-serif;
      color: #fff;
      pointer-events: auto;
    }

    .yt-summary-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: rgba(255, 255, 255, 0.9);
      font-size: 18px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      opacity: 0.96;
      transition: opacity 140ms ease, transform 140ms ease, color 140ms ease;
    }

    .yt-summary-button:hover:not(:disabled) {
      color: #ffffff;
      transform: scale(1.04);
    }

    .yt-summary-button:disabled {
      cursor: not-allowed;
      opacity: 0.42;
      transform: none;
    }

    .yt-summary-button:focus-visible {
      outline: 2px solid rgba(255, 255, 255, 0.9);
      outline-offset: -6px;
    }

    .yt-summary-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      font-size: 17px;
      text-shadow: 0 0 8px rgba(0, 0, 0, 0.35);
    }

    .yt-summary-sr {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .yt-summary-toast {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      margin: 0;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(17, 17, 17, 0.92);
      color: #fff;
      font-size: 12px;
      max-width: 220px;
      text-align: right;
      opacity: 0;
      transform: translateY(4px);
      transition: opacity 120ms ease, transform 120ms ease;
      pointer-events: none;
    }

    .yt-summary-toast[data-visible="true"] {
      opacity: 1;
      transform: translateY(0);
    }

    .yt-summary-menu {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      display: flex;
      flex-direction: column;
      min-width: 112px;
      padding: 6px;
      border-radius: 12px;
      background: rgba(18, 18, 18, 0.96);
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.38);
      opacity: 0;
      transform: translateY(4px);
      pointer-events: none;
      transition: opacity 140ms ease, transform 140ms ease;
    }

    .yt-summary-menu[data-open="true"] {
      opacity: 1;
      transform: translateY(0);
      pointer-events: auto;
    }

    .yt-summary-menu-item {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      min-height: 32px;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: rgba(255, 255, 255, 0.92);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
    }

    .yt-summary-menu-item:hover,
    .yt-summary-menu-item[data-selected="true"] {
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
    }
  `;
}
