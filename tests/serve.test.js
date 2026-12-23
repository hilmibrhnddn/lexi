import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../tools/serve.mjs';

test('the local server sends part of a file when asked, as GitHub Pages does', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lexi-serve-'));
  writeFileSync(join(dir, 'a.m4a'), '0123456789');
  const server = await startServer(dir);
  try {
    const get = (range) => fetch(`${server.url}/a.m4a`, { headers: range ? { range } : {} });
    const part = await get('bytes=2-4');
    assert.deepEqual([part.status, part.headers.get('content-range'), part.headers.get('content-type'), await part.text()], [206, 'bytes 2-4/10', 'audio/mp4', '234']);
    assert.equal(await (await get('bytes=7-')).text(), '789');
    assert.equal((await get('bytes=10-')).status, 416);
    const all = await get();
    assert.deepEqual([all.status, all.headers.get('accept-ranges'), await all.text()], [200, 'bytes', '0123456789']);
  } finally { await server.close(); rmSync(dir, { recursive: true, force: true }); }
});
