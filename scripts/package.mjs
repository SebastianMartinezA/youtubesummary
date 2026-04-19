import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { pipeline } from 'node:stream/promises';
import yazl from 'yazl';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const artifactsDir = path.join(rootDir, 'artifacts');
const outputFile = path.join(artifactsDir, 'youtube-digest-extension.zip');

async function main() {
  await mkdir(artifactsDir, { recursive: true });
  await rm(outputFile, { force: true });
  await zipDirectory(distDir, outputFile);
  console.log(`Wrote ${outputFile}`);
}

async function zipDirectory(sourceDir, destinationFile) {
  const zipfile = new yazl.ZipFile();
  await addDirectoryToZip(zipfile, sourceDir, sourceDir);
  zipfile.end();
  await pipeline(zipfile.outputStream, createWriteStream(destinationFile));
}

async function addDirectoryToZip(zipfile, rootDirPath, currentDirPath) {
  const entries = await readdir(currentDirPath, { withFileTypes: true });

  for (const entry of entries) {
    const absolutePath = path.join(currentDirPath, entry.name);
    const relativePath = path.relative(rootDirPath, absolutePath).replaceAll(path.sep, '/');

    if (entry.isDirectory()) {
      await addDirectoryToZip(zipfile, rootDirPath, absolutePath);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    const fileStats = await stat(absolutePath);
    zipfile.addFile(absolutePath, relativePath, {
      mtime: fileStats.mtime,
      mode: fileStats.mode
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
