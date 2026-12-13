import {
  buildTranscriptPanelRequest,
  collectPanelSegments,
  resolvePanelLanguage,
  type PanelClientContext
} from '@transcript/get-panel';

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
    ytcfg?: {
      get?: (key: string) => unknown;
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
  const customEvent = event as CustomEvent<{ requestId?: string; language?: string }>;
  const videoId = getCurrentVideoId();
  const language = typeof customEvent.detail?.language === 'string' ? customEvent.detail.language : '';
  const cacheKey = `${videoId ?? 'unknown'}|${language}`;
  if (cacheKey !== transcriptCache.cacheKey) {
    transcriptCache.cacheKey = cacheKey;
    transcriptCache.successfulPayload = null;
    transcriptCache.pendingPayload = null;
  }

  const transcriptRequest =
    transcriptCache.successfulPayload !== null
      ? Promise.resolve(transcriptCache.successfulPayload)
      : transcriptCache.pendingPayload ??
        (transcriptCache.pendingPayload = readTranscriptFromPage(language)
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
  cacheKey: string;
  successfulPayload: Awaited<ReturnType<typeof readTranscriptFromPage>> | null;
  pendingPayload: Promise<Awaited<ReturnType<typeof readTranscriptFromPage>>> | null;
} = {
  cacheKey: '',
  successfulPayload: null,
  pendingPayload: null
};

async function readTranscriptFromPage(language: string) {
  const existingSegments = readTranscriptSegmentsFromDom(document);
  if (existingSegments.length > 0) {
    return {
      transcriptText: existingSegments.map((segment) => segment.text).join(' '),
      segments: existingSegments,
      source: 'dom' as const
    };
  }

  const videoId = getCurrentVideoId();
  if (!videoId) {
    return null;
  }

  const panelSegments = await readTranscriptFromPanel(videoId, language);
  if (panelSegments.length === 0) {
    return null;
  }

  return {
    transcriptText: panelSegments.map((segment) => segment.text).join(' '),
    segments: panelSegments,
    source: 'panel' as const
  };
}

async function readTranscriptFromPanel(videoId: string, language: string) {
  try {
    const context = readPanelClientContext(language);
    const request = buildTranscriptPanelRequest(videoId, context);
    const response = await fetch('/youtubei/v1/get_panel?prettyPrint=false', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      return [];
    }

    return collectPanelSegments(await response.json());
  } catch {
    return [];
  }
}

function readPanelClientContext(language: string): PanelClientContext {
  const config = window.ytcfg;
  const readConfig = (key: string) => {
    const value = config?.get?.(key);
    return typeof value === 'string' ? value : '';
  };
  const userAgent = navigator.userAgent;

  return {
    clientVersion: readConfig('INNERTUBE_CLIENT_VERSION'),
    hl: resolvePanelLanguage(language) || readConfig('HL') || navigator.language || 'en',
    gl: readConfig('GL'),
    visitorData: readConfig('VISITOR_DATA'),
    userAgent,
    osName: detectOsName(userAgent),
    platform: /Android|iPhone|iPad|Mobile/iu.test(userAgent) ? 'MOBILE' : 'DESKTOP'
  };
}

function detectOsName(userAgent: string) {
  if (/Windows/iu.test(userAgent)) {
    return 'Windows';
  }

  if (/Android/iu.test(userAgent)) {
    return 'Android';
  }

  if (/iPhone|iPad|iPod/iu.test(userAgent)) {
    return 'iOS';
  }

  if (/Mac OS X|Macintosh/iu.test(userAgent)) {
    return 'Macintosh';
  }

  return 'Linux';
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

function getCurrentVideoId() {
  const url = new URL(window.location.href);
  return url.searchParams.get('v');
}
