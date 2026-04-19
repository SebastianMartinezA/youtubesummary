import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

const rootDir = process.cwd();

type PackageJson = {
  scripts?: Record<string, string>;
};

describe('regression suite configuration', () => {
  it('exposes a dedicated regression test script for the critical extension paths', () => {
    const packageJson = JSON.parse(
      readFileSync(path.join(rootDir, 'package.json'), 'utf8')
    ) as PackageJson;

    const script = packageJson.scripts?.['test:regression'];
    const verifyScript = packageJson.scripts?.['verify:regression'];
    const assetsScript = packageJson.scripts?.['assets:webstore'];
    const packageScript = packageJson.scripts?.package;

    expect(script).toBeTruthy();
    expect(verifyScript).toBeTruthy();
    expect(assetsScript).toBeTruthy();
    expect(packageScript).toBeTruthy();
    expect(script).toContain('tests/shared/manifest-location.test.ts');
    expect(script).toContain('tests/options/options.test.ts');
    expect(script).toContain('tests/content/youtube-controller.test.ts');
    expect(script).toContain('tests/background/worker.test.ts');
    expect(packageScript).toContain('scripts/package.mjs');
  });

  it('documents how to run the regression suite', () => {
    const readme = readFileSync(path.join(rootDir, 'README.md'), 'utf8');

    expect(readme).toContain('npm run test:regression');
    expect(readme).toContain('artifacts/youtube-digest-extension.zip');
    expect(readme).toContain('npm run assets:webstore');
    expect(readme).not.toMatch(/\/Users\/[^)\s]+/);
  });

  it('keeps the minimum Chrome Web Store publication docs in the repo', () => {
    expect(existsSync(path.join(rootDir, 'docs/webstore/listing.md'))).toBe(true);
    expect(existsSync(path.join(rootDir, 'docs/webstore/release-checklist.md'))).toBe(true);
    expect(existsSync(path.join(rootDir, 'docs/webstore/privacy-policy.md'))).toBe(true);
    expect(existsSync(path.join(rootDir, 'docs/webstore/privacy.html'))).toBe(true);
    expect(existsSync(path.join(rootDir, 'docs/webstore/support.html'))).toBe(true);
    expect(existsSync(path.join(rootDir, 'docs/index.html'))).toBe(true);
    expect(existsSync(path.join(rootDir, 'LICENSE'))).toBe(true);
  });

  it('keeps internal planning docs out of the public repo surface', () => {
    const gitignore = readFileSync(path.join(rootDir, '.gitignore'), 'utf8');

    expect(gitignore).toContain('docs/superpowers/');
    expect(existsSync(path.join(rootDir, 'docs/superpowers'))).toBe(false);
  });

  it('keeps public publication docs free of fake support URLs', () => {
    const issueTemplateConfig = readFileSync(
      path.join(rootDir, '.github/ISSUE_TEMPLATE/config.yml'),
      'utf8'
    );
    const listing = readFileSync(path.join(rootDir, 'docs/webstore/listing.md'), 'utf8');
    const privacyHtml = readFileSync(path.join(rootDir, 'docs/webstore/privacy.html'), 'utf8');
    const supportHtml = readFileSync(path.join(rootDir, 'docs/webstore/support.html'), 'utf8');

    expect(issueTemplateConfig).not.toContain('example.com');
    expect(listing).not.toContain('<your-github-pages-domain>');
    expect(privacyHtml).not.toContain('Use the public support route you publish');
    expect(supportHtml).not.toContain('Use the support method you publish');
  });

  it('builds release artifacts without publishing source maps in dist', () => {
    execFileSync('node', ['scripts/build.mjs'], {
      cwd: rootDir,
      stdio: 'pipe'
    });

    const distEntries = readdirSync(path.join(rootDir, 'dist'), { recursive: true });
    expect(distEntries.some((entry) => entry.toString().endsWith('.map'))).toBe(false);
  });

  it('keeps the built YouTube content script free of top-level ESM exports', () => {
    execFileSync('node', ['scripts/build.mjs'], {
      cwd: rootDir,
      stdio: 'pipe'
    });

    const builtContentScript = readFileSync(
      path.join(rootDir, 'dist/content/youtube-content.js'),
      'utf8'
    );

    expect(builtContentScript).not.toMatch(/\nexport\s*\{/);
  });
});
