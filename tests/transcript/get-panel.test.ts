import { describe, expect, it } from 'vitest';

import {
  buildTranscriptPanelParams,
  buildTranscriptPanelRequest,
  collectPanelSegments,
  parsePanelTimestamp,
  resolvePanelLanguage,
  TRANSCRIPT_PANEL_ID
} from '@transcript/get-panel';

const CLIENT = {
  clientVersion: '2.20261210.10.00',
  hl: 'en',
  gl: 'US',
  visitorData: 'visitor-data',
  userAgent: 'Mozilla/5.0',
  osName: 'Linux',
  platform: 'DESKTOP' as const
};

function panelPayload(contents: unknown[]) {
  return {
    responseContext: { visitorData: 'visitor-data' },
    content: {
      engagementPanelSectionListRenderer: {
        header: {
          engagementPanelTitleHeaderRenderer: { title: { runs: [{ text: 'Transcript' }] } }
        },
        content: {
          sectionListRenderer: { contents }
        }
      }
    },
    frameworkUpdates: { entityBatchUpdate: { mutations: [] } }
  };
}

describe('buildTranscriptPanelParams', () => {
  it('matches the protobuf YouTube itself sends for a known video id', () => {
    expect(buildTranscriptPanelParams('dQw4w9WgXcQ')).toBe('qgkPCgtkUXc0dzlXZ1hjURgB');
  });

  it('encodes field 149 wrapping the video id and the field 3 flag', () => {
    const decoded = atob(buildTranscriptPanelParams('jNQXAC9IVRw'));
    const bytes = Array.from(decoded, (char) => char.charCodeAt(0));
    expect(bytes.slice(0, 3)).toEqual([0xaa, 0x09, 0x0f]);
    expect(bytes[3]).toBe(0x0a);
    expect(bytes[4]).toBe(0x0b);
    expect(decoded.slice(5, 16)).toBe('jNQXAC9IVRw');
    expect(bytes.slice(16)).toEqual([0x18, 0x01]);
  });
});

describe('buildTranscriptPanelRequest', () => {
  it('sends the modern transcript panel id with a minimal WEB client context', () => {
    const request = buildTranscriptPanelRequest('dQw4w9WgXcQ', CLIENT);

    expect(request.panelId).toBe(TRANSCRIPT_PANEL_ID);
    expect(request.params).toBe('qgkPCgtkUXc0dzlXZ1hjURgB');
    expect(request.context.client).toMatchObject({
      clientName: 'WEB',
      clientVersion: '2.20261210.10.00',
      hl: 'en',
      gl: 'US',
      visitorData: 'visitor-data',
      platform: 'DESKTOP'
    });
  });

  it('honours the preferred language through hl', () => {
    const request = buildTranscriptPanelRequest('dQw4w9WgXcQ', { ...CLIENT, hl: 'es' });
    expect(request.context.client.hl).toBe('es');
  });
});

describe('collectPanelSegments', () => {
  it('collects segments wrapped in chapter markers in document order', () => {
    const payload = panelPayload([
      {
        itemSectionRenderer: {
          contents: [
            {
              macroMarkersPanelItemViewModel: {
                item: {
                  timelineItemViewModel: {
                    contentItems: [
                      { transcriptSegmentViewModel: { timestamp: '0:00', simpleText: 'first line' } }
                    ]
                  }
                }
              }
            },
            {
              macroMarkersPanelItemViewModel: {
                item: {
                  timelineItemViewModel: {
                    contentItems: [
                      { transcriptSegmentViewModel: { timestamp: '0:12', simpleText: 'second line' } }
                    ]
                  }
                }
              }
            }
          ]
        }
      }
    ]);

    expect(collectPanelSegments(payload)).toEqual([
      { text: 'first line', startMs: 0, timestampText: '0:00' },
      { text: 'second line', startMs: 12_000, timestampText: '0:12' }
    ]);
  });

  it('collects segments when the panel has no chapter wrapper', () => {
    const payload = panelPayload([
      {
        itemSectionRenderer: {
          contents: [
            {
              timelineItemViewModel: {
                contentItems: [
                  { transcriptSegmentViewModel: { timestamp: '1:02:03', simpleText: 'late line' } }
                ]
              }
            }
          ]
        }
      }
    ]);

    expect(collectPanelSegments(payload)).toEqual([
      { text: 'late line', startMs: 3_723_000, timestampText: '1:02:03' }
    ]);
  });

  it('skips blank segments and ignores duplicated entities', () => {
    const segment = { transcriptSegmentViewModel: { timestamp: '0:05', simpleText: 'once' } };
    const payload = panelPayload([
      { itemSectionRenderer: { contents: [{ timelineItemViewModel: { contentItems: [segment, segment] } }] } },
      {
        itemSectionRenderer: {
          contents: [
            { timelineItemViewModel: { contentItems: [{ transcriptSegmentViewModel: { simpleText: '   ' } }] } }
          ]
        }
      }
    ]);

    expect(collectPanelSegments(payload)).toEqual([
      { text: 'once', startMs: 5_000, timestampText: '0:05' }
    ]);
  });

  it('returns an empty list when the panel has no transcript', () => {
    expect(collectPanelSegments(panelPayload([{ itemSectionRenderer: { contents: [] } }]))).toEqual([]);
    expect(collectPanelSegments(null)).toEqual([]);
    expect(collectPanelSegments({ content: {} })).toEqual([]);
  });

  it('normalizes whitespace inside segments', () => {
    const payload = panelPayload([
      {
        itemSectionRenderer: {
          contents: [
            {
              timelineItemViewModel: {
                contentItems: [
                  { transcriptSegmentViewModel: { timestamp: '0:01', simpleText: '  a \n b  ' } }
                ]
              }
            }
          ]
        }
      }
    ]);

    expect(collectPanelSegments(payload)[0]?.text).toBe('a b');
  });
});

describe('resolvePanelLanguage', () => {
  it('maps the option labels to hl codes', () => {
    expect(resolvePanelLanguage('English')).toBe('en');
    expect(resolvePanelLanguage(' spanish ')).toBe('es');
    expect(resolvePanelLanguage('Portuguese')).toBe('pt');
  });

  it('passes through values that already are codes', () => {
    expect(resolvePanelLanguage('es')).toBe('es');
    expect(resolvePanelLanguage('pt-BR')).toBe('pt-BR');
  });

  it('returns an empty value for free text so the page language wins', () => {
    expect(resolvePanelLanguage('')).toBe('');
    expect(resolvePanelLanguage('Argentinian')).toBe('');
  });
});

describe('parsePanelTimestamp', () => {
  it('parses m:ss and h:mm:ss', () => {
    expect(parsePanelTimestamp('0:08')).toBe(8_000);
    expect(parsePanelTimestamp('12:34')).toBe(754_000);
    expect(parsePanelTimestamp('1:17:33')).toBe(4_653_000);
  });

  it('rejects values it cannot trust', () => {
    expect(parsePanelTimestamp(undefined)).toBeUndefined();
    expect(parsePanelTimestamp('soon')).toBeUndefined();
    expect(parsePanelTimestamp('1:2:3:4')).toBeUndefined();
  });
});
