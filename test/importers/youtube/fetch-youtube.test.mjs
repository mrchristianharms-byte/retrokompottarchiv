import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const sourceDirectory = fileURLToPath(new URL('../../../src/importers/youtube/', import.meta.url));

test('YouTube: Module laden isoliert ohne Abhängigkeiten oder Netzwerkzugriff', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'youtube-modules-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of [
    'archive-cache.mjs', 'fetch-youtube.mjs', 'fetch-youtube-videos.mjs',
    'fetch-youtube-playlists.mjs', 'youtube-data-api.mjs',
  ]) {
    await copyFile(join(sourceDirectory, name), join(directory, name));
  }
  const script = `
    import assert from 'node:assert/strict';
    globalThis.fetch = () => { throw new Error('Unerwarteter Netzwerkzugriff'); };
    const { createYoutubeSources } = await import(process.argv[1]);
    assert.equal(createYoutubeSources().videos.mode, 'scraper');
    assert.equal(createYoutubeSources({ apiKey: 'fixture-key' }).videos.mode, 'api');
  `;
  const { stdout, stderr } = await execFileAsync(process.execPath, [
    '--input-type=module', '-e', script, join(directory, 'fetch-youtube.mjs'),
  ], { cwd: directory });
  assert.equal(stdout, '');
  assert.equal(stderr, '');
});
