import { mkdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const artifactsDir = path.join(rootDir, 'artifacts');
const outputFile = path.join(artifactsDir, 'youtube-summary-extension.tgz');

async function main() {
  await mkdir(artifactsDir, { recursive: true });
  await execFileAsync('tar', ['-czf', outputFile, '-C', distDir, '.']);
  console.log(`Wrote ${outputFile}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
