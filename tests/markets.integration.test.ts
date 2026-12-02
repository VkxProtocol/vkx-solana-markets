import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  CoinGeckoSolanaClient,
  SolanaOnchainInspector,
  SolanaMarketsService,
} from '../src/index.js';

function startMockServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse, body: string) => void,
): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => handler(req, res, body));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as any;
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise<void>((r) => server.close(() => r())),
      });
    });
  });
}

test('SolanaMarketsService separates CoinGecko provenance from Solana RPC and falls back on 429', async () => {
  let cgHits = 0;
  let force429 = false;
  let capturedHeader = '';

  const cgServer = await startMockServer((req, res) => {
    cgHits += 1;
    capturedHeader = String(req.headers['x-cg-demo-api-key'] || '');
    if (force429) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'rate limited' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: [
          {
            id: 'solana_pool1',
            type: 'pool',
            attributes: {
              address: 'pool1',
              name: 'RAY / USDC',
              base_token_price_usd: '4.50',
              reserve_in_usd: '1500000',
              volume_usd: { h24: '3200000' },
              price_change_percentage: { h24: '9.5', h1: '1.2' },
              fdv_usd: '2400000000',
              pool_created_at: new Date(Date.now() - 10 * 24 * 3_600_000).toISOString(),
            },
            relationships: {
              base_token: { data: { id: 'solana_4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R' } },
              quote_token: { data: { id: 'solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' } },
              dex: { data: { id: 'raydium' } },
            },
          },
        ],
        included: [
          {
            id: 'solana_4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
            type: 'token',
            attributes: { symbol: 'RAY', name: 'Raydium' },
          },
        ],
      }),
    );
  });

  // First RPC fails with 503, second succeeds to verify failover
  const failingRpc = await startMockServer((_req, res) => {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end('unavailable');
  });

  const okRpc = await startMockServer((_req, res, body) => {
    const rpcReq = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        jsonrpc: '2.0',
        id: rpcReq.id,
        result: {
          context: { slot: 12345 },
          value: {
            owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
            lamports: 1461600,
            executable: false,
            rentEpoch: 0,
            data: {
              program: 'spl-token',
              space: 82,
              parsed: {
                type: 'mint',
                info: {
                  decimals: 6,
                  supply: '555000000000000',
                  mintAuthority: null,
                  freezeAuthority: null,
                  isInitialized: true,
                },
              },
            },
          },
        },
      }),
    );
  });

  try {
    const cgClient = new CoinGeckoSolanaClient({
      apiKey: 'demo-key-placeholder',
      tier: 'demo',
      coingeckoBaseUrl: cgServer.url,
      geckoTerminalBaseUrl: cgServer.url,
      cacheTtlMs: 1,
    });
    const rpcInspector = new SolanaOnchainInspector({ rpcUrls: [failingRpc.url, okRpc.url] });
    const service = new SolanaMarketsService({ coingeckoClient: cgClient, onchainInspector: rpcInspector });

    const live = await service.discoverTokens({ category: 'all' });
    assert.equal(live.status, 'success');
    assert.equal(live.items.length, 1);
    assert.equal(capturedHeader, 'demo-key-placeholder');
    assert.equal(live.items[0].provenance.marketDataSource, 'coingecko');
    assert.equal(live.items[0].provenance.onchainDataSource, 'solana_rpc');
    assert.equal(live.items[0].onchain.rpcEndpointUsed, okRpc.url);
    assert.equal(live.items[0].security.riskLevel, 'low');

    // Now force 429 on both CG and fallback to prove stale cache resilience without returning zeros
    await new Promise((r) => setTimeout(r, 15));
    force429 = true;
    const staleRes = await service.discoverTokens({ category: 'all', forceRefresh: true });
    assert.equal(staleRes.status, 'success');
    assert.equal(staleRes.isStaleCache, true);
    assert.equal(staleRes.items[0].priceUsd, 4.5);
    assert.ok(cgHits >= 2);
  } finally {
    await Promise.all([cgServer.close(), failingRpc.close(), okRpc.close()]);
  }
});

test('CoinGecko Analyst plan uses x-cg-pro-api-key, tracks usage, and falls back to GeckoTerminal after 401/expiration', async () => {
  let proHeaderSeen = '';
  let returnAuthError = false;

  const proMock = await startMockServer((req, res) => {
    proHeaderSeen = String(req.headers['x-cg-pro-api-key'] || '');
    if (returnAuthError) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'API key expired' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: {
          id: 'solana_JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
          type: 'token',
          attributes: {
            name: 'Jupiter',
            symbol: 'JUP',
            price_usd: '0.98',
            fdv_usd: '9800000000',
            volume_usd: { h24: '22000000' },
          },
        },
      }),
    );
  });

  const gtFallback = await startMockServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: {
          id: 'solana_JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
          type: 'token',
          attributes: {
            name: 'Jupiter Fallback',
            symbol: 'JUP',
            price_usd: '0.97',
          },
        },
      }),
    );
  });

  try {
    const client = new CoinGeckoSolanaClient({
      apiKey: 'analyst-test-token',
      plan: 'analyst',
      coingeckoBaseUrl: proMock.url,
      geckoTerminalBaseUrl: gtFallback.url,
      expiresAtIso: '2099-12-31T23:59:59Z',
      cacheTtlMs: 1,
    });

    const info1 = await client.fetchTokenInfo('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', true);
    assert.equal(info1.found, true);
    assert.equal(info1.source, 'coingecko');
    assert.equal(info1.priceUsd, 0.98);
    assert.equal(proHeaderSeen, 'analyst-test-token');

    // Simulate Dec 31 Analyst expiration (HTTP 401 on Pro API) -> automatic fallback to GeckoTerminal
    returnAuthError = true;
    const info2 = await client.fetchTokenInfo('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', true);
    assert.equal(info2.found, true);
    assert.equal(info2.source, 'geckoterminal');
    const stats = client.getUsageStats();
    assert.equal(stats.plan, 'analyst');
    assert.equal(stats.planFallbackActive, true);
    assert.equal(stats.authRejectedCount, 1);
    assert.ok(stats.limitationNote?.includes('GeckoTerminal'));
  } finally {
    await Promise.all([proMock.close(), gtFallback.close()]);
  }
});
