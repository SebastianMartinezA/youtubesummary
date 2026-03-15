import type {
  TranscriptExtractInput,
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

export class TranscriptExtractor {
  readonly #fetchTranscript: TranscriptFetcher;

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
    const captionTrack = this.#findCaptionTrack(input.pageData);
    if (captionTrack?.baseUrl) {
      try {
        const transcriptXml = await this.#fetchTranscript(captionTrack.baseUrl);
        const segments = this.#parseCaptionXml(transcriptXml);
        if (segments.length > 0) {
          return {
            status: 'success',
            reason: null,
            source: 'captions',
            transcriptText: joinSegments(segments),
            ...(captionTrack.languageCode ? { transcriptLanguage: captionTrack.languageCode } : {}),
            segments
          };
        }
      } catch {
        // Fall through to visible transcript extraction if the remote captions fail.
      }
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
      reason: 'no-captions',
      source: 'none',
      transcriptText: '',
      ...(captionTrack?.languageCode ? { transcriptLanguage: captionTrack.languageCode } : {}),
      segments: []
    };
  }

  #findCaptionTrack(pageData: unknown): CaptionTrack | null {
    const captionTracks = findCaptionTracks(pageData);
    if (!captionTracks) {
      return null;
    }

    const prioritizedTracks = [...captionTracks].sort(compareCaptionTrackPriority);

    for (const track of prioritizedTracks) {
      if (isRecord(track) && typeof track.baseUrl === 'string') {
        return {
          baseUrl: track.baseUrl,
          ...(typeof track.languageCode === 'string' ? { languageCode: track.languageCode } : {})
        };
      }
    }

    return null;
  }

  #parseCaptionXml(transcriptXml: string): TranscriptSegment[] {
    const xml = new DOMParser().parseFromString(transcriptXml, 'text/xml');

    return Array.from(xml.querySelectorAll('text')).reduce<TranscriptSegment[]>((segments, node) => {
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
