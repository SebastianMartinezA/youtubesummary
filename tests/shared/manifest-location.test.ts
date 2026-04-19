import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const rootDir = process.cwd();

describe('manifest source location', () => {
  it('keeps the source manifest under src so loading the repo root cannot pretend to be a built extension', () => {
    expect(existsSync(path.join(rootDir, 'manifest.json'))).toBe(false);
    expect(existsSync(path.join(rootDir, 'src/manifest.json'))).toBe(true);
  });

  it('keeps the source manifest valid for the packaged extension', () => {
    const manifest = JSON.parse(
      readFileSync(path.join(rootDir, 'src/manifest.json'), 'utf8')
    ) as {
      manifest_version: number;
      name?: string;
      background?: { service_worker?: string };
      content_scripts?: Array<{ js?: string[] }>;
      options_page?: string;
      web_accessible_resources?: Array<{ resources?: string[] }>;
    };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('Summary for Youtube');
    expect(manifest.background?.service_worker).toBe('background.js');
    expect(manifest.options_page).toBe('options/index.html');
    expect(manifest.content_scripts?.[0]?.js).toContain('content/youtube-content.js');
    expect(manifest.web_accessible_resources?.[0]?.resources).toEqual(['content/page-bridge.js']);
  });
});
