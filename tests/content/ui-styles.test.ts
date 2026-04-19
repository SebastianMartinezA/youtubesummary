import { describe, expect, it } from 'vitest';

import { getUiStyles } from '@content/ui/styles';

describe('YouTube summary button styles', () => {
  it('matches the native YouTube right-control button footprint and transitions', () => {
    const styles = getUiStyles();

    expect(styles).toContain('width: 48px;');
    expect(styles).toContain('height: 40px;');
    expect(styles).toContain('border-radius: 0;');
    expect(styles).toContain('transition: opacity 0.1s cubic-bezier(0, 0, 0.2, 1);');
    expect(styles).toContain('.yt-summary-button::before');
    expect(styles).toContain('.yt-summary-button:hover:not(:disabled)::before');
    expect(styles).toContain('width: 36px;');
    expect(styles).toContain('height: 36px;');
    expect(styles).toContain('background: rgba(255, 255, 255, 0.1);');
    expect(styles).toContain('.yt-summary-icon svg');
    expect(styles).toContain('width: 24px;');
    expect(styles).toContain('height: 24px;');
  });

  it('uses a frosted tooltip closer to the native YouTube player tooltip', () => {
    const styles = getUiStyles();

    expect(styles).toContain('.yt-summary-tooltip');
    expect(styles).toContain('font-size: 12.98px;');
    expect(styles).toContain('border-radius: 8px;');
    expect(styles).toContain('backdrop-filter: blur(16px);');
    expect(styles).toContain('padding: 8px 10px;');
    expect(styles).toContain('right: 0;');
    expect(styles).not.toContain('left: 50%;');
  });
});
