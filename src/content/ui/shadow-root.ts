export interface ShadowUiRefs {
  host: HTMLDivElement;
  root: ShadowRoot;
}

export function ensureShadowHost(
  document: Document,
  mountPoint: HTMLElement,
  insertBefore?: Element | null
): ShadowUiRefs {
  const existing = mountPoint.querySelector<HTMLDivElement>('[data-yt-summary-host="true"]');
  if (existing?.shadowRoot) {
    return {
      host: existing,
      root: existing.shadowRoot
    };
  }

  const host = document.createElement('div');
  host.dataset.ytSummaryHost = 'true';
  host.style.position = 'relative';
  host.style.display = 'inline-flex';
  host.style.flex = '0 0 auto';
  host.style.alignItems = 'stretch';
  host.style.height = '100%';
  host.style.pointerEvents = 'auto';
  host.style.zIndex = '1';

  const root = host.attachShadow({ mode: 'open' });
  if (insertBefore && insertBefore.parentElement === mountPoint) {
    mountPoint.insertBefore(host, insertBefore);
  } else {
    mountPoint.append(host);
  }

  return { host, root };
}
