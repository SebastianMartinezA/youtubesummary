import { describe, expect, it } from 'vitest';

import { MAX_CAPTION_CACHE_ENTRIES, TranscriptExtractor } from '@transcript/extractor';

describe('TranscriptExtractor caption cache eviction', () => {
  it('evicts the oldest caption track when the cache exceeds its limit', async () => {
    let fetchCalls = 0;
    const extractor = new TranscriptExtractor({
      fetchTranscript: async (url) => {
        fetchCalls += 1;
        return `<?xml version="1.0"?><transcript><text start="0" dur="1">${url}</text></transcript>`;
      }
    });

    for (let index = 0; index < MAX_CAPTION_CACHE_ENTRIES + 1; index += 1) {
      await extractor.extract({
        pageData: {
          captions: {
            playerCaptionsTracklistRenderer: {
              captionTracks: [{ baseUrl: `https://captions.example/${index}`, languageCode: 'en' }]
            }
          }
        },
        document: new DOMParser().parseFromString('<html></html>', 'text/html'),
        title: 'Fixture title',
        channelName: 'Fixture channel',
        url: `https://www.youtube.com/watch?v=${index}`
      });
    }

    await extractor.extract({
      pageData: {
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [{ baseUrl: 'https://captions.example/0', languageCode: 'en' }]
          }
        }
      },
      document: new DOMParser().parseFromString('<html></html>', 'text/html'),
      title: 'Fixture title',
      channelName: 'Fixture channel',
      url: 'https://www.youtube.com/watch?v=0'
    });

    expect(fetchCalls).toBe(MAX_CAPTION_CACHE_ENTRIES + 2);
  });
});
