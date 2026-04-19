import type {
  TranscriptExtractInput,
  TranscriptFailureReason,
  TranscriptExtractionResult,
  TranscriptSegment
} from './types';

type CaptionTrack = {
  baseUrl?: string;
  languageCode?: string;
};

type TranscriptFetcher = (url: string) => Promise<string>;

interface TranscriptExtractorOptions {
  fetchTranscript?: TranscriptFetcher;
}

type CachedCaptionTranscript = {
  segments: TranscriptSegment[];
  reason: 'parse-failed' | 'transcript-empty' | 'fetch-failed';
};

export const MAX_CAPTION_CACHE_ENTRIES = 12;

export class TranscriptExtractor {
  readonly #fetchTranscript: TranscriptFetcher;
  readonly #captionCache = new Map<string, Promise<CachedCaptionTranscript>>();

  constructor(options: TranscriptExtractorOptions = {}) {
    this.#fetchTranscript =
      options.fetchTranscript ??
      (async (url) => {
        const response = await fetch(url, { credentials: 'include' });
        if (!response.ok) {
          throw new Error(`Transcript fetch failed: ${response.status}`);
        }
        return response.text();
      });
  }

  async extract(input: TranscriptExtractInput): Promise<TranscriptExtractionResult> {
    const captionTrackResult = this.#findCaptionTrack(input.pageData);
    const captionTrack = captionTrackResult.track;
    let missingReason: TranscriptFailureReason = captionTrackResult.reason;

    if (captionTrack?.baseUrl) {
      const cachedTranscript = await this.#readCachedCaptionTranscript(captionTrack.baseUrl);
      if (cachedTranscript.segments.length > 0) {
        return {
          status: 'success',
          reason: null,
          source: 'captions',
          transcriptText: joinSegments(cachedTranscript.segments),
          ...(captionTrack.languageCode ? { transcriptLanguage: captionTrack.languageCode } : {}),
          segments: cachedTranscript.segments
        };
      }

      missingReason = cachedTranscript.reason;
    }

    const domSegments = this.#parseTranscriptDom(input.document);
    if (domSegments.length > 0) {
      return {
        status: 'success',
        reason: null,
        source: 'dom',
        transcriptText: joinSegments(domSegments),
        ...(captionTrack?.languageCode ? { transcriptLanguage: captionTrack.languageCode } : {}),
        segments: domSegments
      };
    }

    return {
      status: 'missing',
      reason: missingReason,
      source: 'none',
      transcriptText: '',
      ...(captionTrack?.languageCode ? { transcriptLanguage: captionTrack.languageCode } : {}),
      segments: []
    };
  }

  #findCaptionTrack(pageData: unknown): {
    track: CaptionTrack | null;
    reason: 'no-captions' | 'track-missing';
  } {
    const captionTracks = findCaptionTracks(pageData);
    if (!captionTracks) {
      return {
        track: null,
        reason: 'no-captions'
      };
    }

    const prioritizedTracks = [...captionTracks].sort(compareCaptionTrackPriority);

    for (const track of prioritizedTracks) {
      if (isRecord(track) && typeof track.baseUrl === 'string') {
        return {
          track: {
            baseUrl: track.baseUrl,
            ...(typeof track.languageCode === 'string' ? { languageCode: track.languageCode } : {})
          },
          reason: 'no-captions'
        };
      }
    }

    return {
      track: null,
      reason: 'track-missing'
    };
  }

  #parseCaptionXml(transcriptXml: string): {
    segments: TranscriptSegment[];
    reason: 'parse-failed' | 'transcript-empty';
  } {
    const xml = new DOMParser().parseFromString(transcriptXml, 'text/xml');
    if (xml.querySelector('parsererror')) {
      return {
        segments: [],
        reason: 'parse-failed'
      };
    }

    const segments = Array.from(xml.querySelectorAll('text')).reduce<TranscriptSegment[]>((segments, node) => {
        const text = normalizeText(node.textContent);
        if (!text) {
          return segments;
        }

        segments.push({
          text,
          startMs: secondsToMs(parseNumber(node.getAttribute('start'))),
          durationMs: secondsToMs(parseNumber(node.getAttribute('dur')))
        });

        return segments;
      }, []);

    return {
      segments,
      reason: 'transcript-empty'
    };
  }

  #readCachedCaptionTranscript(baseUrl: string): Promise<CachedCaptionTranscript> {
    const cached = this.#captionCache.get(baseUrl);
    if (cached) {
      this.#captionCache.delete(baseUrl);
      this.#captionCache.set(baseUrl, cached);
      return cached;
    }

    const pendingTranscript = this.#fetchTranscript(baseUrl)
      .then((transcriptXml) => this.#parseCaptionXml(transcriptXml))
      .catch(() => ({
        segments: [],
        reason: 'fetch-failed' as const
      }));

    if (this.#captionCache.size >= MAX_CAPTION_CACHE_ENTRIES) {
      const oldestKey = this.#captionCache.keys().next().value;
      if (oldestKey) {
        this.#captionCache.delete(oldestKey);
      }
    }
    this.#captionCache.set(baseUrl, pendingTranscript);
    return pendingTranscript;
  }

  #parseTranscriptDom(document: Document): TranscriptSegment[] {
    const transcriptNodes = document.querySelectorAll(
      'ytd-transcript-segment-renderer, .ytd-transcript-segment-renderer'
    );

    return Array.from(transcriptNodes).reduce<
      TranscriptSegment[]
    >((segments, node) => {
        const text = normalizeText(
          node.querySelector('.segment-text, [class*="segment-text"], [data-start-ms]')?.textContent
        );
        if (!text) {
          return segments;
        }

        segments.push({
          text,
          timestampText:
            normalizeText(
              node.querySelector('.segment-timestamp, [class*="segment-timestamp"]')?.textContent
            ) || undefined
        });

        return segments;
      }, []);
  }
}

function normalizeText(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  return value.replace(/\s+/g, ' ').trim();
}

function parseNumber(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function secondsToMs(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value * 1000);
}

function joinSegments(segments: TranscriptSegment[]): string {
  return segments.map((segment) => segment.text).join(' ');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function findCaptionTracks(value: unknown, maxDepth = 6): unknown[] | null {
  return findCaptionTracksRecursive(value, maxDepth, new Set());
}

function findCaptionTracksRecursive(
  value: unknown,
  depthRemaining: number,
  seen: Set<unknown>
): unknown[] | null {
  if (depthRemaining < 0 || !value || typeof value !== 'object' || seen.has(value)) {
    return null;
  }

  seen.add(value);
  const record = value as Record<string, unknown>;

  const directTracks = record.captionTracks;
  if (Array.isArray(directTracks)) {
    return directTracks;
  }

  const captions = record.captions;
  if (isRecord(captions)) {
    const renderer = captions.playerCaptionsTracklistRenderer;
    if (isRecord(renderer) && Array.isArray(renderer.captionTracks)) {
      return renderer.captionTracks;
    }
  }

  for (const nestedValue of Object.values(record)) {
    if (Array.isArray(nestedValue)) {
      for (const item of nestedValue) {
        const nestedTracks = findCaptionTracksRecursive(item, depthRemaining - 1, seen);
        if (nestedTracks) {
          return nestedTracks;
        }
      }
      continue;
    }

    const nestedTracks = findCaptionTracksRecursive(nestedValue, depthRemaining - 1, seen);
    if (nestedTracks) {
      return nestedTracks;
    }
  }

  return null;
}

function compareCaptionTrackPriority(left: unknown, right: unknown): number {
  return captionTrackPriority(left) - captionTrackPriority(right);
}

function captionTrackPriority(value: unknown): number {
  if (!isRecord(value)) {
    return 10;
  }

  const kind = typeof value.kind === 'string' ? value.kind.toLowerCase() : '';
  const vssId = typeof value.vssId === 'string' ? value.vssId.toLowerCase() : '';

  if (kind === 'asr' || vssId.startsWith('a.')) {
    return 5;
  }

  return 0;
}
