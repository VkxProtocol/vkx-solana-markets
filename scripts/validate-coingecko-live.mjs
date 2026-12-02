import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskSecret, resolveMarketsEnv } from '../src/config/env.js';
import { CoinGeckoSolanaClient } from '../src/providers/coingeckoClient.js';
import { SolanaOnchainInspector } from '../src/providers/solanaOnchain.js';
import { SolanaMarketsService } from '../src/marketsService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const REPORT_OUT = path.resolve(PROJECT_ROOT, '../../LIVE_API_VALIDATION.md');

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

async function timed(fn) {
  const start = performance.now();
  const res = await fn();
  return { res, latencyMs: Math.round(performance.now() - start) };
}

async function main() {
  const env = resolveMarketsEnv(PROJECT_ROOT);
  if (!env.apiKey) {
    console.log('COINGECKO_API_KEY is unset in environment / .env.local.');
    console.log('Insert your CoinGecko Analyst key into .env.local (never in git) and re-run:');
    console.log('  node --import tsx scripts/validate-coingecko-live.mjs');
    process.exitCode = 2;
    return;
  }

  const client = new CoinGeckoSolanaClient({
    apiKey: env.apiKey,
    plan: env.plan,
    coingeckoBaseUrl: env.baseUrl,
    expiresAtIso: env.expiresAtIso,
  });
  const rpc = new SolanaOnchainInspector({ rpcUrls: env.rpcUrls });
  const service = new SolanaMarketsService({ coingeckoClient: client, onchainInspector: rpc, demoMode: false });

  const checks = [];

  const keyCheck = await timed(() => client.pingKeyStatus());
  checks.push({
    endpoint: keyCheck.res.endpoint,
    ok: keyCheck.res.ok,
    status: keyCheck.res.statusCode,
    latencyMs: keyCheck.latencyMs,
    note: keyCheck.res.ok ? 'Authenticated OK' : (keyCheck.res.errorMessage || 'Failed'),
  });

  const newPools = await timed(() => client.fetchPoolsByFeed('new_pools', true));
  checks.push({
    endpoint: '/onchain/networks/solana/new_pools',
    ok: newPools.res.status === 'success',
    status: newPools.res.status,
    source: newPools.res.source,
    count: newPools.res.pools.length,
    latencyMs: newPools.latencyMs,
    error: newPools.res.errorMessage || '-',
  });

  const trending = await timed(() => client.fetchPoolsByFeed('trending_pools', true));
  checks.push({
    endpoint: '/onchain/networks/solana/trending_pools',
    ok: trending.res.status === 'success',
    status: trending.res.status,
    source: trending.res.source,
    count: trending.res.pools.length,
    latencyMs: trending.latencyMs,
    error: trending.res.errorMessage || '-',
  });

  const tokenInfo = await timed(() => client.fetchTokenInfo(JUP_MINT, true));
  checks.push({
    endpoint: `/onchain/networks/solana/tokens/${JUP_MINT}`,
    ok: tokenInfo.res.found,
    source: tokenInfo.res.source,
    latencyMs: tokenInfo.latencyMs,
    symbol: tokenInfo.res.symbol || '-',
    priceUsd: tokenInfo.res.priceUsd ?? null,
    error: tokenInfo.res.errorMessage || '-',
  });

  const tokenPools = await timed(() => client.fetchTokenPools(JUP_MINT, true));
  checks.push({
    endpoint: `/onchain/networks/solana/tokens/${JUP_MINT}/pools`,
    ok: tokenPools.res.status === 'success',
    source: tokenPools.res.source,
    count: tokenPools.res.pools.length,
    latencyMs: tokenPools.latencyMs,
    error: tokenPools.res.errorMessage || '-',
  });

  const firstPool = tokenPools.res.pools[0]?.pool?.poolAddress;
  if (firstPool) {
    const ohlcv = await timed(() => client.fetchPoolOhlcv(firstPool, 'hour', 1, 24));
    checks.push({
      endpoint: `/onchain/networks/solana/pools/${firstPool}/ohlcv/hour`,
      ok: ohlcv.res.candles.length > 0,
      source: ohlcv.res.source,
      candles: ohlcv.res.candles.length,
      latencyMs: ohlcv.latencyMs,
      error: ohlcv.res.errorMessage || '-',
    });
  }

  const combined = await timed(() => service.discoverTokens({ category: 'all', limit: 6, forceRefresh: false }));
  const telemetry = client.getUsageStats();

  const md = [
    '# Live CoinGecko Analyst API Validation — VKX Solana Markets & Alpha',
    '',
    `- **Run Timestamp (UTC):** ${new Date().toISOString()}`,
    `- **Plan / Base URL:** \`${env.plan}\` · \`${env.baseUrl}\``,
    `- **Credential Status:** Configured (${maskSecret(env.apiKey)}, never persisted in repo)`,
    `- **Plan Expiration Guard:** \`${env.expiresAtIso || 'unset'}\` · fallback active: \`${telemetry.planFallbackActive}\``,
    '',
    '## Probed Endpoints',
    '',
    '```json',
    JSON.stringify(checks, null, 2),
    '```',
    '',
    '## Combined Solana Discovery + RPC + CryptoShield Snapshot',
    '',
    `- Discovery status: \`${combined.res.status}\`, items returned: **${combined.res.items.length}**, \`isDemoFixture\`: \`${combined.res.isDemoFixture}\`, \`isStaleCache\`: \`${combined.res.isStaleCache}\``,
    '',
    '## API Usage Telemetry',
    '',
    '```json',
    JSON.stringify(telemetry, null, 2),
    '```',
    '',
  ].join('\n');

  fs.writeFileSync(REPORT_OUT, md, 'utf8');
  console.log(`Live validation written to ${REPORT_OUT}`);
  console.log(JSON.stringify({ checks, telemetry }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
