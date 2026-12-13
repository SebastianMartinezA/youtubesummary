import { describe, expect, it } from 'vitest';

import { TranscriptExtractor } from '@transcript/extractor';

const captionXml = `<?xml version="1.0" encoding="utf-8" ?><transcript>
  <text start="0.0" dur="1.5">Hello &amp; welcome</text>
  <text start="1.5" dur="2.0">This is the second line.</text>
  <text start="3.5" dur="2.0">Final line.</text>
</transcript>`;

describe('TranscriptExtractor', () => {
  it('extracts transcript text from caption tracks', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => captionXml
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/transcript',
                languageCode: 'en',
                name: { simpleText: 'English' }
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=caption'
    });

    expect(result.status).toBe('success');
    expect(result.transcriptText).toBe('Hello & welcome This is the second line. Final line.');
    expect(result.transcriptLanguage).toBe('en');
    expect(result.segments).toHaveLength(3);
  });

  it('falls back to visible transcript DOM when caption tracks are unavailable', async () => {
    const document = new DOMParser().parseFromString(
      `
      <html>
        <body>
          <ytd-transcript-segment-renderer>
            <div id="content">
              <span class="segment-timestamp">0:00</span>
              <yt-formatted-string class="segment-text">Fallback line one</yt-formatted-string>
            </div>
          </ytd-transcript-segment-renderer>
          <ytd-transcript-segment-renderer>
            <div id="content">
              <span class="segment-timestamp">0:03</span>
              <yt-formatted-string class="segment-text">Fallback line two</yt-formatted-string>
            </div>
          </ytd-transcript-segment-renderer>
        </body>
      </html>
      `,
      'text/html'
    );

    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => {
        throw new Error('should not be called');
      }
    });

    const result = await extractor.extract({
      pageData: {},
      document,
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=fallback'
    });

    expect(result.status).toBe('success');
    expect(result.source).toBe('dom');
    expect(result.transcriptText).toBe('Fallback line one Fallback line two');
  });

  it('normalizes unusual formatting and empty chunks', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () =>
        `<?xml version="1.0"?><transcript><text start="0.0" dur="1.0">  First&#39;s line  </text><text start="1.0" dur="1.0">\n</text><text start="2.0" dur="1.0">Second line</text></transcript>`
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/formatting',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=format'
    });

    expect(result.transcriptText).toBe("First's line Second line");
    expect(result.segments).toHaveLength(2);
  });

  it('reports a clear missing transcript status when nothing is available', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => {
        throw new Error('no transcript');
      }
    });

    const result = await extractor.extract({
      pageData: {},
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=missing'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('no-captions');
    expect(result.transcriptText).toBe('');
  });

  it('reports track-missing when caption metadata exists without a usable track URL', async () => {
    const extractor = new TranscriptExtractor();

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=trackmissing'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('track-missing');
  });

  it('prefers non-ASR caption tracks when multiple transcript tracks are present', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async (url) =>
        `<?xml version="1.0"?><transcript><text start="0.0" dur="1.0">${url}</text></transcript>`
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/asr',
                languageCode: 'en',
                kind: 'asr',
                vssId: 'a.en'
              },
              {
                baseUrl: 'https://captions.example/manual',
                languageCode: 'en',
                vssId: '.en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=preferredtrack'
    });

    expect(result.status).toBe('success');
    expect(result.transcriptText).toContain('https://captions.example/manual');
  });

  it('reports fetch-failed when a caption track exists but the transcript cannot be loaded', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => {
        throw new Error('network failed');
      }
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/fail',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=fetchfail'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('fetch-failed');
  });

  it('reports transcript-empty when the caption response contains no usable text', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => `<?xml version="1.0"?><transcript><text start="0.0" dur="1.0">   </text></transcript>`
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/empty',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=empty'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('transcript-empty');
  });

  it('reports parse-failed when the caption response is malformed', async () => {
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => '<transcript><text start="0">Broken'
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/badxml',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=parsefail'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('parse-failed');
  });

  it('skips caption URLs that are gated behind a proof-of-origin token', async () => {
    let fetchCalls = 0;
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => {
        fetchCalls += 1;
        return '';
      }
    });

    const result = await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://www.youtube.com/api/timedtext?v=gated&exp=xpe&caps=asr',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=gated'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('pot-required');
    expect(fetchCalls).toBe(0);
  });

  it('ignores caption tracks that belong to the previous video after an in-page navigation', async () => {
    let fetchCalls = 0;
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => {
        fetchCalls += 1;
        return captionXml;
      }
    });

    const result = await extractor.extract({
      pageData: {
        videoDetails: { videoId: 'previous' },
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/previous-track',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=current'
    });

    expect(result.status).toBe('missing');
    expect(result.reason).toBe('track-missing');
    expect(fetchCalls).toBe(0);
  });

  it('caches caption fetches for the same transcript track URL', async () => {
    let fetchCalls = 0;
    const extractor = new TranscriptExtractor({
      fetchTranscript: async () => {
        fetchCalls += 1;
        return captionXml;
      }
    });

    const input = {
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: 'https://captions.example/cached-track',
                languageCode: 'en'
              }
            ]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=cached'
    };

    const first = await extractor.extract(input);
    const second = await extractor.extract(input);

    expect(first.status).toBe('success');
    expect(second.status).toBe('success');
    expect(fetchCalls).toBe(1);
  });
});
