import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createStaticServer, resolveSafePath, ROOT } from '../scripts/serve.mjs';

test('static server serves index and blocks traversal', async () => {
  const server = createStaticServer(ROOT);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const home = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type'), /text\/html/);
    assert.match(await home.text(), /TOWN SIM 2000/);
    const missing = await fetch(`http://127.0.0.1:${port}/does-not-exist.js`);
    assert.equal(missing.status, 404);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('resolveSafePath stays inside the project root', () => {
  assert.equal(resolveSafePath(ROOT, '/'), path.join(ROOT, 'index.html'));
  assert.equal(resolveSafePath(ROOT, '/../etc/passwd'), null);
  assert.equal(resolveSafePath(ROOT, '/%2e%2e/%2e%2e/etc/passwd'), null);
  assert.equal(resolveSafePath(ROOT, '/src/main.js'), path.join(ROOT, 'src', 'main.js'));
  assert.equal(resolveSafePath(ROOT, '/bad%00name'), null);
});

test('server rejects non-GET methods', async () => {
  const server = createStaticServer(ROOT);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST' });
    assert.equal(res.status, 405);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
