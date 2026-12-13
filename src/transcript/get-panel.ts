import type { TranscriptSegment } from './types';

export const TRANSCRIPT_PANEL_ID = 'PAmodern_transcript_view';

/**
 * The options page stores a human label ("English", "Spanish") because the same
 * value feeds the prompt ("Respond in ..."). get_panel needs a real `hl` code,
 * so map the labels we ship and pass through anything that already looks like a
 * code. Unknown labels fall back to the page language instead of sending junk.
 */
const LANGUAGE_CODES: Record<string, string> = {
  arabic: 'ar',
  chinese: 'zh',
  english: 'en',
  french: 'fr',
  german: 'de',
  hindi: 'hi',
  italian: 'it',
  japanese: 'ja',
  korean: 'ko',
  portuguese: 'pt',
  russian: 'ru',
  spanish: 'es'
};

export function resolvePanelLanguage(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  if (/^[a-z]{2,3}(-[a-z]{2,4})?$/i.test(trimmed)) {
    return trimmed;
  }

  return LANGUAGE_CODES[trimmed.toLowerCase()] ?? '';
}

export interface PanelClientContext {
  clientVersion: string;
  hl: string;
  gl: string;
  visitorData: string;
  userAgent: string;
  osName: string;
  osVersion?: string;
  platform: 'DESKTOP' | 'MOBILE' | 'TABLET' | 'TV';
}

export interface TranscriptPanelRequest {
  context: {
    client: {
      clientName: 'WEB';
      clientVersion: string;
      hl: string;
      gl: string;
      visitorData: string;
      userAgent: string;
      osName: string;
      osVersion: string;
      platform: string;
    };
  };
  panelId: string;
  params: string;
}

/**
 * `params` is a two-field protobuf message:
 *   field 149 (length-delimited) { field 1: videoId, field 3: 1 }
 * YouTube builds it per video and does not accept anything else for get_panel.
 */
export function buildTranscriptPanelParams(videoId: string): string {
  const videoBytes = Array.from(videoId, (char) => char.charCodeAt(0));
  const inner = [0x0a, videoBytes.length, ...videoBytes, 0x18, 0x01];
  const outer = [0xaa, 0x09, inner.length, ...inner];

  return bytesToBase64(outer);
}

export function buildTranscriptPanelRequest(
  videoId: string,
  client: PanelClientContext
): TranscriptPanelRequest {
  return {
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: client.clientVersion,
        hl: client.hl,
        gl: client.gl,
        visitorData: client.visitorData,
        userAgent: client.userAgent,
        osName: client.osName,
        osVersion: client.osVersion ?? '',
        platform: client.platform
      }
    },
    panelId: TRANSCRIPT_PANEL_ID,
    params: buildTranscriptPanelParams(videoId)
  };
}

/**
 * get_panel wraps transcript segments differently depending on whether the video
 * has chapters (`macroMarkersPanelItemViewModel.item.timelineItemViewModel`) or
 * not (`itemSectionRenderer.contents[].timelineItemViewModel`), so collect every
 * `transcriptSegmentViewModel` in document order instead of pinning one path.
 */
export function collectPanelSegments(payload: unknown): TranscriptSegment[] {
  const root = isRecord(payload) ? payload : null;
  if (!root) {
    return [];
  }

  const panelContents = readPath(root, [
    'content',
    'engagementPanelSectionListRenderer',
    'content',
    'sectionListRenderer',
    'contents'
  ]);

  const scoped = Array.isArray(panelContents) ? collectSegmentsInOrder(panelContents) : [];
  const segments = scoped.length > 0 ? scoped : collectSegmentsInOrder([root]);

  return dedupeSegments(segments);
}

export function parsePanelTimestamp(value: unknown): number | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const match = value.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!match) {
    return undefined;
  }

  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const minutes = Number.parseInt(match[2] ?? '0', 10);
  const seconds = Number.parseInt(match[3] ?? '0', 10);
  if (![hours, minutes, seconds].every((part) => Number.isFinite(part))) {
    return undefined;
  }

  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

function collectSegmentsInOrder(nodes: unknown[]): TranscriptSegment[] {
  const segments: TranscriptSegment[] = [];
  const stack: unknown[] = [...nodes].reverse();

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') {
      continue;
    }

    if (Array.isArray(node)) {
      for (let index = node.length - 1; index >= 0; index -= 1) {
        stack.push(node[index]);
      }
      continue;
    }

    const record = node as Record<string, unknown>;
    const segment = record.transcriptSegmentViewModel;
    if (isRecord(segment)) {
      const text = typeof segment.simpleText === 'string' ? segment.simpleText.replace(/\s+/g, ' ').trim() : '';
      if (text) {
        const startMs = parsePanelTimestamp(segment.timestamp);
        const timestampText = typeof segment.timestamp === 'string' ? segment.timestamp.trim() : undefined;
        segments.push({
          text,
          ...(startMs !== undefined ? { startMs } : {}),
          ...(timestampText ? { timestampText } : {})
        });
      }
    }

    const values = Object.values(record).reverse();
    for (const value of values) {
      if (value && typeof value === 'object') {
        stack.push(value);
      }
    }
  }

  return segments;
}

function dedupeSegments(segments: TranscriptSegment[]): TranscriptSegment[] {
  const seen = new Set<string>();
  const unique: TranscriptSegment[] = [];

  for (const segment of segments) {
    const key = `${segment.startMs ?? ''}\u0000${segment.text}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(segment);
  }

  return unique;
}

function readPath(root: Record<string, unknown>, path: string[]): unknown {
  let current: unknown = root;
  for (const key of path) {
    if (!isRecord(current)) {
      return undefined;
    }

    current = current[key];
  }

  return current;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: number[]): string {
  let output = '';

  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    const chunk = (first << 16) | ((second ?? 0) << 8) | (third ?? 0);

    output += BASE64_ALPHABET[(chunk >> 18) & 63];
    output += BASE64_ALPHABET[(chunk >> 12) & 63];
    output += second === undefined ? '=' : BASE64_ALPHABET[(chunk >> 6) & 63];
    output += third === undefined ? '=' : BASE64_ALPHABET[chunk & 63];
  }

  return output;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
