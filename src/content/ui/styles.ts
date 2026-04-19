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
      font-family: Roboto, Arial, sans-serif;
      color: #fff;
      pointer-events: auto;
    }

    .yt-summary-button {
      position: relative;
      display: block;
      width: 48px;
      height: 40px;
      margin: 0;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: rgb(238, 238, 238);
      line-height: 0;
      cursor: pointer;
      opacity: 1;
      transition: opacity 0.1s cubic-bezier(0, 0, 0.2, 1);
    }

    .yt-summary-button::before {
      content: '';
      position: absolute;
      top: 2px;
      left: 6px;
      width: 36px;
      height: 36px;
      border-radius: 999px;
      background: transparent;
      transition: background-color 0.1s cubic-bezier(0, 0, 0.2, 1);
    }

    .yt-summary-button:hover:not(:disabled) {
      opacity: 1;
    }

    .yt-summary-button:hover:not(:disabled)::before,
    .yt-summary-button:focus-visible::before {
      background: rgba(255, 255, 255, 0.1);
    }

    .yt-summary-button:disabled {
      cursor: not-allowed;
      opacity: 0.42;
      background: transparent;
    }

    .yt-summary-button[data-state="unavailable"] {
      cursor: not-allowed;
      opacity: 0.42;
    }

    .yt-summary-button:focus-visible {
      outline: 1px solid rgba(255, 255, 255, 0.85);
      outline-offset: -2px;
    }

    .yt-summary-icon {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.28);
    }

    .yt-summary-icon svg {
      width: 24px;
      height: 24px;
      display: block;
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

    .yt-summary-tooltip {
      position: absolute;
      right: 0;
      bottom: calc(100% + 10px);
      white-space: nowrap;
      opacity: 0;
      transition: opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      pointer-events: none;
      z-index: 2;
    }

    .yt-summary-tooltip-text {
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(24, 24, 27, 0.76);
      color: rgb(238, 238, 238);
      font-size: 12.98px;
      font-weight: 500;
      line-height: 1;
      letter-spacing: 0.01em;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
      backdrop-filter: blur(16px);
      backdrop-filter: blur(16px) saturate(1.05);
      -webkit-backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px) saturate(1.05);
    }

    .yt-summary-button:hover + .yt-summary-tooltip,
    .yt-summary-button:focus-visible + .yt-summary-tooltip {
      opacity: 1;
    }

    .yt-summary-toast {
      position: absolute;
      right: 0;
      bottom: calc(100% + 8px);
      margin: 0;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(17, 17, 20, 0.9);
      color: #fff;
      font-size: 12px;
      max-width: 220px;
      text-align: right;
      opacity: 0;
      transform: translateY(4px);
      transition:
        opacity 200ms cubic-bezier(0.4, 0, 0.2, 1),
        transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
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
      min-width: 176px;
      padding: 8px;
      border-radius: 14px;
      background: rgba(16, 18, 24, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: 0 14px 28px rgba(0, 0, 0, 0.34);
      backdrop-filter: blur(14px) saturate(1.04);
      -webkit-backdrop-filter: blur(14px) saturate(1.04);
      opacity: 0;
      transform: translateY(4px);
      pointer-events: none;
      transition:
        opacity 200ms cubic-bezier(0.4, 0, 0.2, 1),
        transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
    }

    .yt-summary-menu-heading {
      padding: 6px 8px 4px;
      color: rgba(255, 255, 255, 0.42);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .yt-summary-menu-divider {
      height: 1px;
      margin: 6px 4px;
      background: rgba(255, 255, 255, 0.07);
    }

    .yt-summary-provider-selector {
      display: flex;
      gap: 6px;
      padding: 0 4px 4px;
    }

    .yt-summary-provider-chip {
      flex: 1 1 0;
      min-height: 28px;
      padding: 0 8px;
      border: 1px solid transparent;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.04);
      color: rgba(255, 255, 255, 0.68);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      text-align: center;
      transition:
        background-color 200ms cubic-bezier(0.4, 0, 0.2, 1),
        color 200ms cubic-bezier(0.4, 0, 0.2, 1),
        border-color 200ms cubic-bezier(0.4, 0, 0.2, 1);
    }

    .yt-summary-provider-chip:hover {
      background: rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.9);
    }

    .yt-summary-provider-chip[aria-pressed="true"] {
      background: rgba(70, 109, 217, 0.14);
      border-color: rgba(124, 164, 255, 0.26);
      color: rgba(235, 243, 255, 0.98);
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
      min-height: 30px;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: rgba(255, 255, 255, 0.88);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
      transition:
        background-color 200ms cubic-bezier(0.4, 0, 0.2, 1),
        color 200ms cubic-bezier(0.4, 0, 0.2, 1);
    }

    .yt-summary-menu-item:hover,
    .yt-summary-menu-item[data-selected="true"] {
      background: rgba(255, 255, 255, 0.09);
      color: #fff;
    }
  `;
}
