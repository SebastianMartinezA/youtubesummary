import { build, context } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const watch = process.argv.includes('--watch');
const includeSourceMaps = watch || process.argv.includes('--sourcemap');
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');

const entries = [
  { in: 'src/background/index.ts', out: 'background' },
  { in: 'src/content/youtube-content.ts', out: 'content/youtube-content' },
  { in: 'src/content/provider-content.ts', out: 'content/provider-content' },
  { in: 'src/content/page-bridge.ts', out: 'content/page-bridge' },
  { in: 'src/options/main.ts', out: 'options/main' }
];

async function copyStaticAssets() {
  await mkdir(path.join(distDir, 'options'), { recursive: true });
  await mkdir(path.join(distDir, 'icons'), { recursive: true });
  await cp(path.join(rootDir, 'src/manifest.json'), path.join(distDir, 'manifest.json'));
  await cp(path.join(rootDir, 'src/options/index.html'), path.join(distDir, 'options/index.html'));
  await cp(path.join(rootDir, 'src/options/styles.css'), path.join(distDir, 'options/styles.css'));
  await cp(path.join(rootDir, 'src/assets/icons'), path.join(distDir, 'icons'), { recursive: true });
}

async function startBuild() {
  await rm(distDir, { recursive: true, force: true });
  await mkdir(path.join(distDir, 'content'), { recursive: true });
  await mkdir(path.join(distDir, 'options'), { recursive: true });
  await mkdir(path.join(distDir, 'icons'), { recursive: true });

  const buildOptions = {
    entryPoints: Object.fromEntries(entries.map((entry) => [entry.out, entry.in])),
    bundle: true,
    format: 'esm',
    target: 'chrome120',
    platform: 'browser',
    outdir: distDir,
    sourcemap: includeSourceMaps,
    logLevel: 'info',
    define: {
      __DEV__: JSON.stringify(watch || process.env.NODE_ENV !== 'production')
    }
  };

  if (watch) {
    const ctx = await context(buildOptions);
    await ctx.watch();
    await copyStaticAssets();
    console.log('Watching extension sources...');
    return;
  }

  await build(buildOptions);
  await copyStaticAssets();
}

startBuild().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
