import test from 'node:test';
import assert from 'node:assert/strict';
import { createMarketsServer } from '../src/server.js';

test('Demo HTTP server serves HTML, health, markets, and rejects invalid mint addresses', async () => {
  const server = createMarketsServer({ demoMode: true });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /VKX Technologies/);
    assert.match(html, /Market data provided by/);
    assert.match(html, /https:\/\/www\.coingecko\.com\//);

    const healthRes = await fetch(`${base}/api/health`);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('cache-control'), 'no-store');
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.demoMode, true);
    assert.equal(typeof health.telemetry.plan, 'string');

    const marketsRes = await fetch(`${base}/api/markets?category=all`);
    const markets = await marketsRes.json();
    assert.equal(markets.status, 'success');
    assert.ok(markets.items.length >= 4);

    const badMint = await fetch(`${base}/api/token/not-a-mint`);
    assert.equal(badMint.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
