import { describe, expect, it } from 'vitest';

import { buildPrompt } from '@prompt/builder';
import type { ExtensionSettings } from '@shared/types';

const baseSettings: ExtensionSettings = {
  defaultProvider: 'chatgpt',
  autoSubmit: true,
  summaryStyle: 'concise',
  optionsTheme: 'system',
  includeMetadata: true,
  preferredLanguage: 'English',
  customPromptInstructions: '',
  menuProviders: ['chatgpt', 'gemini', 'claude'],
  reuseProviderTab: true,
  enableClickableTimestamps: false,
  enableExportCopyTools: false,
  enableQuickPromptPresets: false,
  enableKeyboardShortcut: false,
  enableCopyOnlyAction: false,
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
  it('uses a single short-paragraph instruction for concise summaries by default', () => {
    const prompt = buildPrompt(baseContext, baseSettings);

    expect(prompt).toContain('Response format');
    expect(prompt).toContain('Output only one short paragraph of roughly 80 to 120 words');
    expect(prompt).toContain('No headings. No bullet points.');
    expect(prompt).toContain('Transcript');
    expect(prompt).toContain(baseContext.title);
    expect(prompt).toContain(baseContext.channelName);
  });

  it('switches formatting instructions for bullet summaries', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      summaryStyle: 'bullets'
    });

    expect(prompt).toContain('Output only 3 to 5 bullet points');
    expect(prompt).toContain('No intro paragraph');
  });

  it('uses a strict single-line TL;DR prompt for super concise summaries', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      summaryStyle: 'super_concise'
    });

    expect(prompt).toContain('Output only one sentence of no more than 20 words');
    expect(prompt).toContain('No headings. No bullet points. No preamble.');
  });

  it('adds stronger depth instructions for detailed summaries', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      summaryStyle: 'detailed'
    });

    expect(prompt).toContain('Use short sections titled: Main idea, Key points, Conclusion');
    expect(prompt).toContain('Stay grounded in the transcript');
    expect(prompt).toContain('Do not invent details or filler');
  });

  it('uses custom instructions when the custom style is selected while keeping the shared prompt frame', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      summaryStyle: 'custom',
      preferredLanguage: 'Español',
      customPromptInstructions: 'Write exactly two short paragraphs and end with one open question.'
    });

    expect(prompt).toContain('Respond in Español');
    expect(prompt).toContain('Custom instructions');
    expect(prompt).toContain('Write exactly two short paragraphs and end with one open question.');
    expect(prompt).toContain('Transcript');
  });

  it('falls back to concise instructions when custom style has no custom instructions', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      summaryStyle: 'custom',
      customPromptInstructions: '   '
    });

    expect(prompt).toContain('Output only one short paragraph of roughly 80 to 120 words');
    expect(prompt).not.toContain('Custom instructions');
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

  it('asks for timestamps when clickable timestamps are enabled', () => {
    const prompt = buildPrompt(baseContext, {
      ...baseSettings,
      enableClickableTimestamps: true
    });

    expect(prompt).toContain('When useful, cite timestamps as mm:ss');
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
