export {};

const REQUEST_EVENT = 'yt-summary:page-data-request';
const RESPONSE_EVENT = 'yt-summary:page-data-response';
const TRANSCRIPT_REQUEST_EVENT = 'yt-summary:transcript-request';
const TRANSCRIPT_RESPONSE_EVENT = 'yt-summary:transcript-response';

declare global {
  interface Window {
    ytInitialPlayerResponse?: unknown;
    __INITIAL_PLAYER_RESPONSE__?: unknown;
    ytInitialData?: unknown;
    yt?: {
      config_?: Record<string, unknown>;
    };
  }
}

document.addEventListener(REQUEST_EVENT, (event) => {
  const customEvent = event as CustomEvent<{ requestId?: string }>;
  const pageWindow = window as Window & {
    ytInitialPlayerResponse?: unknown;
    __INITIAL_PLAYER_RESPONSE__?: unknown;
  };
  const payload = pageWindow.ytInitialPlayerResponse ?? pageWindow.__INITIAL_PLAYER_RESPONSE__ ?? null;

  document.dispatchEvent(
    new CustomEvent(RESPONSE_EVENT, {
      detail: {
        requestId: customEvent.detail?.requestId,
        payload: JSON.stringify(payload)
      }
    })
  );
});

document.addEventListener(TRANSCRIPT_REQUEST_EVENT, (event) => {
  const customEvent = event as CustomEvent<{ requestId?: string }>;
  const videoKey = getCurrentVideoKey();
  if (videoKey !== transcriptCache.videoKey) {
    transcriptCache.videoKey = videoKey;
    transcriptCache.successfulPayload = null;
    transcriptCache.pendingPayload = null;
  }

  const transcriptRequest =
    transcriptCache.successfulPayload !== null
      ? Promise.resolve(transcriptCache.successfulPayload)
      : transcriptCache.pendingPayload ??
        (transcriptCache.pendingPayload = readTranscriptFromPage()
          .then((payload) => {
            if (payload && payload.segments.length > 0) {
              transcriptCache.successfulPayload = payload;
            }
            return payload;
          })
          .finally(() => {
            transcriptCache.pendingPayload = null;
          }));

  void transcriptRequest
    .then((payload) => {
      document.dispatchEvent(
        new CustomEvent(TRANSCRIPT_RESPONSE_EVENT, {
          detail: {
            requestId: customEvent.detail?.requestId,
            payload: JSON.stringify(payload)
          }
        })
      );
    })
    .catch(() => {
      document.dispatchEvent(
        new CustomEvent(TRANSCRIPT_RESPONSE_EVENT, {
          detail: {
            requestId: customEvent.detail?.requestId,
            payload: JSON.stringify(null)
          }
        })
      );
    });
});

const transcriptCache: {
  videoKey: string;
  successfulPayload: Awaited<ReturnType<typeof readTranscriptFromPage>> | null;
  pendingPayload: Promise<Awaited<ReturnType<typeof readTranscriptFromPage>>> | null;
} = {
  videoKey: '',
  successfulPayload: null,
  pendingPayload: null
};

async function readTranscriptFromPage() {
  const existingSegments = readTranscriptSegmentsFromDom(document);
  if (existingSegments.length > 0) {
    return {
      transcriptText: existingSegments.map((segment) => segment.text).join(' '),
      segments: existingSegments
    };
  }

  const params = findTranscriptParams(window.ytInitialData);
  const app = document.querySelector('ytd-app') as { resolveCommand?: (command: unknown) => void } | null;
  if (!params || typeof app?.resolveCommand !== 'function') {
    return null;
  }

  app.resolveCommand({
    getTranscriptEndpoint: {
      params
    }
  });

  const loadedSegments = await waitForTranscriptSegments(document, 3200);
  if (loadedSegments.length === 0) {
    return null;
  }

  return {
    transcriptText: loadedSegments.map((segment) => segment.text).join(' '),
    segments: loadedSegments
  };
}

function findTranscriptParams(initialData: unknown): string | null {
  const panels = (initialData as { engagementPanels?: unknown[] } | null)?.engagementPanels;
  if (!Array.isArray(panels)) {
    return null;
  }

  for (const panel of panels) {
    const renderer = (panel as {
      engagementPanelSectionListRenderer?: {
        targetId?: string;
        content?: {
          continuationItemRenderer?: {
            continuationEndpoint?: {
              getTranscriptEndpoint?: {
                params?: string;
              };
            };
          };
        };
      };
    }).engagementPanelSectionListRenderer;

    if (renderer?.targetId !== 'engagement-panel-searchable-transcript') {
      continue;
    }

    const params = renderer.content?.continuationItemRenderer?.continuationEndpoint?.getTranscriptEndpoint?.params;
    if (typeof params === 'string' && params) {
      return params;
    }
  }

  return null;
}

function readTranscriptSegmentsFromDom(documentRef: Document) {
  return Array.from(
    documentRef.querySelectorAll('ytd-transcript-segment-renderer, .ytd-transcript-segment-renderer')
  ).reduce<Array<{ text: string; timestampText?: string; startMs?: number }>>((segments, node) => {
    const text = normalizeText(
      node.querySelector('.segment-text, [class*="segment-text"], [data-start-ms]')?.textContent
    );
    if (!text) {
      return segments;
    }

    const timestampText = normalizeText(
      node.querySelector('.segment-timestamp, [class*="segment-timestamp"]')?.textContent
    );
    const startMsValue =
      node.querySelector<HTMLElement>('[data-start-ms]')?.getAttribute('data-start-ms') ??
      (node as HTMLElement).getAttribute('data-start-ms');
    const startMs = parsePositiveInteger(startMsValue);

    segments.push({
      text,
      ...(startMs !== undefined ? { startMs } : {}),
      ...(timestampText ? { timestampText } : {})
    });
    return segments;
  }, []);
}

async function waitForTranscriptSegments(documentRef: Document, timeoutMs: number) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    const segments = readTranscriptSegmentsFromDom(documentRef);
    if (segments.length > 0) {
      return segments;
    }

    await new Promise((resolve) => window.setTimeout(resolve, 120));
  }

  return [];
}

function normalizeText(value: string | null | undefined) {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

function parsePositiveInteger(value: string | null | undefined) {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function getCurrentVideoKey() {
  const url = new URL(window.location.href);
  const videoId = url.searchParams.get('v');
  return videoId ? `${url.pathname}?v=${videoId}` : window.location.href;
}
