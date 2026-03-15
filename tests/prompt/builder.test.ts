import { describe, expect, it } from 'vitest';

import { buildPrompt } from '@prompt/builder';
import type { ExtensionSettings } from '@shared/types';

const baseSettings: ExtensionSettings = {
  defaultProvider: 'chatgpt',
  autoSubmit: true,
  summaryStyle: 'concise',
  includeMetadata: true,
  preferredLanguage: 'English',
  reuseProviderTab: true,
  allowFallbackWithoutTranscript: false,
  devLogging: false
};

const baseContext = {
  title: 'How to Ship Better Browser Extensions',
  channelName: 'Launch Notes',
  url: 'https://www.youtube.com/watch?v=ship123',
  transcriptLanguage: 'en',
  transcriptText: 'First point. Second point. Third point.',
  transcriptWasFallback: false
};

describe('buildPrompt', () => {
  it('includes executive summary, key points, and transcript by default', () => {
    const prompt = buildPrompt(baseContext, baseSettings);

    expect(prompt).toContain('Executive summary');
    expect(prompt).toContain('Key points');
    expect(prompt).toContain('Transcript');
    expect(prompt).toContain(baseContext.title);
    expect(prompt).toContain(baseContext.channelName);
  });

  it('switches formatting instructions for bullet summaries', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      summaryStyle: 'bullets'
    });

    expect(prompt).toContain('Use bullet points for the main summary');
  });

  it('omits metadata when disabled', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      includeMetadata: false
    });

    expect(prompt).not.toContain('Video title');
    expect(prompt).not.toContain(baseContext.channelName);
  });

  it('respects preferred language and incomplete transcript warnings', () => {
    const prompt = buildPrompt(
      {
        ...baseContext,
        transcriptWasFallback: true
      },
      {
        ...baseSettings,
        preferredLanguage: 'Español'
      }
    );

    expect(prompt).toContain('Respond in Español');
    expect(prompt).toContain('mention uncertainty');
  });

  it('builds a context-only fallback prompt when transcript is unavailable', () => {
    const prompt = buildPrompt(
      {
        ...baseContext,
        transcriptText: '',
        transcriptLanguage: undefined
      },
      baseSettings
    );

    expect(prompt).toContain('No transcript was available');
    expect(prompt).not.toContain('Transcript\n');
  });
});
