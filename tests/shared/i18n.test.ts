import { describe, expect, it } from 'vitest';

import { getSummaryUiStrings } from '@shared/i18n';

describe('summary UI localization', () => {
  it('returns Spanish strings for es locales', () => {
    expect(getSummaryUiStrings('es-AR')).toEqual(
      expect.objectContaining({
        summarizeVideo: 'Resumir video',
        chooseProvider: 'Elegir proveedor'
      })
    );
  });

  it('returns Japanese strings for ja locales', () => {
    expect(getSummaryUiStrings('ja-JP')).toEqual(
      expect.objectContaining({
        summarizeVideo: '動画を要約',
        chooseProvider: 'プロバイダーを選択'
      })
    );
  });

  it('falls back to English for unsupported locales', () => {
    expect(getSummaryUiStrings('nl-NL')).toEqual(
      expect.objectContaining({
        summarizeVideo: 'Summarize Video',
        chooseProvider: 'Choose provider'
      })
    );
  });
});
