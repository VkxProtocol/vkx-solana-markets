import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BoundedTtlCache,
  SlidingWindowRateLimiter,
  evaluateSolanaCryptoShield,
  isValidSolanaMint,
  formatRawSupply,
} from '../src/index.js';
import type { OnchainMintMetadata, PoolMetrics } from '../src/types.js';

const baseOnchain = (overrides: Partial<OnchainMintMetadata> = {}): OnchainMintMetadata => ({
  mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
  validAddress: true,
  existsOnChain: true,
  tokenProgram: 'spl-token',
  programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  decimals: 6,
  supplyRaw: '1000000000000',
  supplyFormatted: '1000000',
  mintAuthority: null,
  freezeAuthority: null,
  isInitialized: true,
  extensions: [],
  rpcEndpointUsed: 'https://rpc.example',
  fetchedAtMs: Date.now(),
  source: 'solana_rpc',
  ...overrides,
});

const basePool = (overrides: Partial<PoolMetrics> = {}): PoolMetrics => ({
  poolAddress: '7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm',
  dexId: 'orca',
  baseSymbol: 'JUP',
  quoteSymbol: 'USDC',
  priceUsd: 0.95,
  liquidityUsd: 2_500_000,
  volume24hUsd: 8_000_000,
  priceChange24hPct: 4.5,
  priceChange1hPct: 0.8,
  fdvUsd: 9_000_000_000,
  poolCreatedAtMs: Date.now() - 200 * 24 * 3_600_000,
  ageHours: 200 * 24,
  source: 'coingecko',
  ...overrides,
});

test('isValidSolanaMint rejects malformed keys and accepts real 32-byte pubkeys', () => {
  assert.equal(isValidSolanaMint('JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'), true);
  assert.equal(isValidSolanaMint('0x55d398326f99059ff775485246999027b3197955'), false);
  assert.equal(isValidSolanaMint('not-a-key'), false);
  assert.equal(formatRawSupply('1500000', 6), '1.5');
});

test('BoundedTtlCache distinguishes fresh, stale, expired, and enforces LRU bound', () => {
  const cache = new BoundedTtlCache<string>(2);
  cache.set('a', '1', 100, 500, 1000);
  cache.set('b', '2', 100, 500, 1000);
  assert.equal(cache.get('a', 1050).stale, false);
  assert.equal(cache.get('a', 1200).stale, true);
  assert.equal(cache.get('a', 1600).hit, false);

  cache.set('c', '3', 100, 500, 1000);
  cache.set('d', '4', 100, 500, 1000);
  assert.equal(cache.size, 2);
});

test('SlidingWindowRateLimiter enforces request ceiling and returns retryAfterMs', () => {
  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.tryAcquire(1000).allowed, true);
  assert.equal(limiter.tryAcquire(2000).allowed, true);
  const blocked = limiter.tryAcquire(3000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterMs, 8000);
  assert.equal(limiter.tryAcquire(11001).allowed, true);
});

test('CryptoShield penalizes active mint/freeze authority and Token-2022 risk extensions', () => {
  const safe = evaluateSolanaCryptoShield({
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    pool: basePool(),
    onchain: baseOnchain(),
  });
  assert.equal(safe.riskLevel, 'low');
  assert.equal(safe.dataCompleteness, 'complete');

  const risky = evaluateSolanaCryptoShield({
    mint: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    pool: basePool({ liquidityUsd: 20_000, ageHours: 5 }),
    onchain: baseOnchain({
      mint: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
      tokenProgram: 'token-2022',
      mintAuthority: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin',
      freezeAuthority: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin',
      extensions: ['permanentDelegate'],
    }),
  });
  assert.equal(risky.riskLevel, 'high');
  assert.ok(risky.riskScore >= 85);
  assert.ok(risky.factors.some((f) => f.code === 'MINT_AUTHORITY_ACTIVE'));
  assert.ok(risky.factors.some((f) => f.code === 'TOKEN_2022_RISK_EXTENSIONS'));
});

test('CryptoShield explicitly flags incomplete data instead of marking safe', () => {
  const partial = evaluateSolanaCryptoShield({
    mint: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    pool: basePool({ liquidityUsd: null, ageHours: null }),
    onchain: baseOnchain({ source: 'unavailable', existsOnChain: false }),
  });
  assert.equal(partial.dataCompleteness, 'partial');
  assert.notEqual(partial.riskLevel, 'low');
  assert.ok(partial.missingFields.includes('onchain_mint_account'));
  assert.ok(partial.missingFields.includes('liquidity_usd'));
});
