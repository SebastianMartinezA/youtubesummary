import { describe, expect, it } from 'vitest';

import { ensureSummaryButton } from '@content/ui/button';
import { getSummaryUiStrings } from '@shared/i18n';

describe('summary button markup', () => {
  it('renders an svg icon instead of a text glyph so it can match YouTube controls more closely', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });

    const refs = ensureSummaryButton(root, getSummaryUiStrings('en-US'));

    expect(refs.button.querySelector('.yt-summary-icon svg')).not.toBeNull();
    expect(refs.button.querySelector('.yt-summary-icon')?.textContent?.trim()).toBe('');
  });
});
