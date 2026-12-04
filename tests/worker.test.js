import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import worker from '../src/worker.js';

const publicDir = path.resolve('public');

const mockEnv = {
  ASSETS: {
    async fetch(req) {
      const url = new URL(req.url);
      let filePath = path.join(publicDir, url.pathname === '/' ? 'index.html' : url.pathname);
      try {
        const content = await fs.readFile(filePath, 'utf8');
        return new Response(content, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    },
  },
};

test('GET /api/health returns ok and appCount', async () => {
  const res = await worker.fetch(new Request('https://store.zainaxes.com/api/health'), mockEnv);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.store, 'Axes Store');
  assert.ok(data.appCount >= 1);
});

test('GET /api/catalog returns SaveBin', async () => {
  const res = await worker.fetch(new Request('https://store.zainaxes.com/api/catalog'), mockEnv);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.apps[0].slug, 'savebin');
  assert.equal(data.apps[0].id, 'com.zainaxes.savebin');
});

test('GET /api/check-update detects available update', async () => {
  const res = await worker.fetch(
    new Request('https://store.zainaxes.com/api/check-update?id=com.zainaxes.savebin&versionCode=1&platform=android'),
    mockEnv
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.updateAvailable, true);
  assert.equal(data.latestVersionCode, 2);
  assert.equal(data.latestVersionName, '1.0.1');
  assert.ok(data.downloadUrl.includes('savebin-v1.0.1.apk'));
});

test('GET /api/check-update returns updateAvailable=false when up to date', async () => {
  const res = await worker.fetch(
    new Request('https://store.zainaxes.com/api/check-update?id=com.zainaxes.savebin&versionCode=2&platform=android'),
    mockEnv
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.updateAvailable, false);
});

test('GET /api/download/savebin/android redirects to release binary', async () => {
  const res = await worker.fetch(
    new Request('https://store.zainaxes.com/api/download/savebin/android'),
    mockEnv
  );
  assert.equal(res.status, 302);
  assert.ok(res.headers.get('location').includes('savebin-v1.0.1.apk'));
});

test('GET /app/savebin injects OpenGraph metadata for SaveBin', async () => {
  const res = await worker.fetch(
    new Request('https://store.zainaxes.com/app/savebin'),
    mockEnv
  );
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<title>SaveBin — Axes Store</title>'));
  assert.ok(html.includes('property="og:title" content="SaveBin — Axes Store"'));
});
