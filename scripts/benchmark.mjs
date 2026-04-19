import { build } from 'esbuild';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const rootDir = process.cwd();
const tempDir = path.join(rootDir, '.tmp', 'bench');
const outfile = path.join(tempDir, 'runner.mjs');

await rm(tempDir, { recursive: true, force: true });
await mkdir(tempDir, { recursive: true });

await build({
  entryPoints: [path.join(rootDir, 'scripts/perf/index.ts')],
  outfile,
  bundle: true,
  external: ['jsdom'],
  format: 'esm',
  platform: 'node',
  target: 'node20',
  tsconfig: path.join(rootDir, 'tsconfig.json'),
  define: {
    __DEV__: 'false'
  },
  alias: {
    '@shared': path.join(rootDir, 'src/shared'),
    '@transcript': path.join(rootDir, 'src/transcript'),
    '@prompt': path.join(rootDir, 'src/prompt'),
    '@providers': path.join(rootDir, 'src/providers'),
    '@content': path.join(rootDir, 'src/content')
  },
  logLevel: 'silent'
});

const benchmarkModule = await import(pathToFileURL(outfile).href);
await benchmarkModule.main();
