import { CoinGeckoSolanaClient, type RawDiscoveredPool } from './providers/coingeckoClient.js';
import { isValidSolanaMint, SolanaOnchainInspector } from './providers/solanaOnchain.js';
import { evaluateSolanaCryptoShield } from './security/cryptoShieldScorer.js';
import type {
  DiscoveryResponse,
  MarketCategory,
  OnchainMintMetadata,
  PoolMetrics,
  SolanaMarketToken,
} from './types.js';

export interface MarketsServiceOptions {
  coingeckoClient?: CoinGeckoSolanaClient;
  onchainInspector?: SolanaOnchainInspector;
  demoMode?: boolean;
}

const DEMO_FIXTURES: Array<{
  mint: string;
  symbol: string;
  name: string;
  pool: PoolMetrics;
  onchain: Omit<OnchainMintMetadata, 'fetchedAtMs'>;
}> = [
  {
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    pool: {
      poolAddress: '7qbRF6YsyGuLUVs6Y1q64bdVrfe4ZcUUz1JRdoVNUJnm',
      dexId: 'orca',
      baseSymbol: 'JUP',
      quoteSymbol: 'USDC',
      priceUsd: 0.94,
      liquidityUsd: 4_850_000,
      volume24hUsd: 18_420_000,
      priceChange24hPct: 6.42,
      priceChange1hPct: 1.15,
      fdvUsd: 9_400_000_000,
      poolCreatedAtMs: Date.now() - 420 * 24 * 3_600_000,
      ageHours: 420 * 24,
      source: 'demo_fixture',
    },
    onchain: {
      mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      validAddress: true,
      existsOnChain: true,
      tokenProgram: 'spl-token',
      programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
      decimals: 6,
      supplyRaw: '10000000000000000',
      supplyFormatted: '10000000000',
      mintAuthority: null,
      freezeAuthority: null,
      isInitialized: true,
      extensions: [],
      rpcEndpointUsed: 'demo-fixture',
      source: 'demo_fixture',
    },
  },
  {
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    symbol: 'RAY',
    name: 'Raydium',
    pool: {
      poolAddress: '58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2',
      dexId: 'raydium',
      baseSymbol: 'RAY',
      quoteSymbol: 'USDC',
      priceUsd: 4.62,
      liquidityUsd: 3_120_000,
      volume24hUsd: 9_840_000,
      priceChange24hPct: 11.8,
      priceChange1hPct: 2.34,
      fdvUsd: 2_560_000_000,
      poolCreatedAtMs: Date.now() - 600 * 24 * 3_600_000,
      ageHours: 600 * 24,
      source: 'demo_fixture',
    },
    onchain: {
      mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
      validAddress: true,
      existsOnChain: true,
      tokenProgram: 'spl-token',
      programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
      decimals: 6,
      supplyRaw: '555000000000000',
      supplyFormatted: '555000000',
      mintAuthority: null,
      freezeAuthority: null,
      isInitialized: true,
      extensions: [],
      rpcEndpointUsed: 'demo-fixture',
      source: 'demo_fixture',
    },
  },
  {
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    symbol: 'BONK',
    name: 'Bonk Long-Tail Pool',
    pool: {
      poolAddress: '8BnEgHoWFysVcuFFX7QztDmzuH8r5ZFvyP3sYwn1XTh6',
      dexId: 'meteora',
      baseSymbol: 'BONK',
      quoteSymbol: 'SOL',
      priceUsd: 0.000028,
      liquidityUsd: 890_000,
      volume24hUsd: 4_120_000,
      priceChange24hPct: -3.25,
      priceChange1hPct: -0.45,
      fdvUsd: 2_600_000_000,
      poolCreatedAtMs: Date.now() - 36 * 3_600_000,
      ageHours: 36,
      source: 'demo_fixture',
    },
    onchain: {
      mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
      validAddress: true,
      existsOnChain: true,
      tokenProgram: 'spl-token',
      programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
      decimals: 5,
      supplyRaw: '9270000000000000000',
      supplyFormatted: '92700000000000',
      mintAuthority: null,
      freezeAuthority: null,
      isInitialized: true,
      extensions: [],
      rpcEndpointUsed: 'demo-fixture',
      source: 'demo_fixture',
    },
  },
  {
    mint: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    symbol: 'MICRO',
    name: 'Emerging Long-Tail Token',
    pool: {
      poolAddress: '3nMFwZXwY1s1M5s8vY2u4H7rR8T6fH9b5W1r9J8qL2xA',
      dexId: 'raydium-clmm',
      baseSymbol: 'MICRO',
      quoteSymbol: 'SOL',
      priceUsd: 0.0124,
      liquidityUsd: 28_400,
      volume24hUsd: 164_000,
      priceChange24hPct: 48.1,
      priceChange1hPct: 9.7,
      fdvUsd: 1_240_000,
      poolCreatedAtMs: Date.now() - 7 * 3_600_000,
      ageHours: 7,
      source: 'demo_fixture',
    },
    onchain: {
      mint: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
      validAddress: true,
      existsOnChain: true,
      tokenProgram: 'token-2022',
      programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      decimals: 9,
      supplyRaw: '100000000000000000',
      supplyFormatted: '100000000',
      mintAuthority: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin',
      freezeAuthority: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin',
      isInitialized: true,
      extensions: ['transferFeeConfig', 'permanentDelegate'],
      rpcEndpointUsed: 'demo-fixture',
      source: 'demo_fixture',
    },
  },
];

function classifyCategory(pool: PoolMetrics | null): MarketCategory {
  if (!pool) return 'all';
  if (pool.ageHours !== null && pool.ageHours <= 48) return 'new';
  if (pool.volume24hUsd !== null && pool.volume24hUsd >= 500_000) return 'volume';
  if (pool.liquidityUsd !== null && pool.liquidityUsd >= 500_000) return 'liquidity';
  return 'trending';
}

export class SolanaMarketsService {
  private readonly cg: CoinGeckoSolanaClient;
  private readonly rpc: SolanaOnchainInspector;
  private readonly demoMode: boolean;

  constructor(opts: MarketsServiceOptions = {}) {
    this.cg = opts.coingeckoClient ?? new CoinGeckoSolanaClient();
    this.rpc = opts.onchainInspector ?? new SolanaOnchainInspector();
    this.demoMode = opts.demoMode === true;
  }

  private buildTokenItem(
    mint: string,
    symbol: string,
    name: string,
    pools: PoolMetrics[],
    onchain: OnchainMintMetadata,
    isStaleCache: boolean,
    fetchedAtMs: number,
    logoUrl?: string,
  ): SolanaMarketToken {
    const sortedPools = [...pools].sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0));
    const primary = sortedPools[0] ?? null;
    const security = evaluateSolanaCryptoShield({ mint, pool: primary, onchain });
    const marketDataSource = primary?.source ?? (this.demoMode ? 'demo_fixture' : 'geckoterminal');

    return {
      mint,
      symbol,
      name,
      category: classifyCategory(primary),
      priceUsd: primary?.priceUsd ?? null,
      priceChange24hPct: primary?.priceChange24hPct ?? null,
      priceChange1hPct: primary?.priceChange1hPct ?? null,
      liquidityUsd: primary?.liquidityUsd ?? null,
      volume24hUsd: primary?.volume24hUsd ?? null,
      fdvUsd: primary?.fdvUsd ?? null,
      poolCreatedAtMs: primary?.poolCreatedAtMs ?? null,
      ageHours: primary?.ageHours ?? null,
      primaryPool: primary,
      pools: sortedPools,
      onchain,
      security,
      provenance: {
        marketDataSource,
        onchainDataSource: onchain.source,
        securityEngine: 'vkx-cryptoshield',
        isDemoFixture: marketDataSource === 'demo_fixture' || onchain.source === 'demo_fixture',
        fetchedAtMs,
        isStaleCache,
      },
      logoUrl,
    };
  }

  async discoverTokens(params: {
    category?: MarketCategory;
    searchQuery?: string;
    limit?: number;
    forceRefresh?: boolean;
  } = {}): Promise<DiscoveryResponse> {
    const category = params.category ?? 'all';
    const search = (params.searchQuery ?? '').trim();
    const limit = Math.max(1, Math.min(30, params.limit ?? 15));

    if (search && isValidSolanaMint(search)) {
      const single = await this.inspectByMint(search, params.forceRefresh);
      return {
        status: single ? 'success' : 'empty',
        items: single ? [single] : [],
        isStaleCache: single?.provenance.isStaleCache ?? false,
        isDemoFixture: single?.provenance.isDemoFixture ?? this.demoMode,
        lastUpdatedMs: Date.now(),
      };
    }

    if (this.demoMode) {
      const now = Date.now();
      const items = DEMO_FIXTURES.map((f) =>
        this.buildTokenItem(
          f.mint,
          f.symbol,
          f.name,
          [f.pool],
          { ...f.onchain, fetchedAtMs: now },
          false,
          now,
        ),
      );
      const filtered = this.filterAndSort(items, category, search).slice(0, limit);
      return {
        status: filtered.length > 0 ? 'success' : 'empty',
        items: filtered,
        isStaleCache: false,
        isDemoFixture: true,
        lastUpdatedMs: now,
      };
    }

    const feed = category === 'new' ? 'new_pools' : 'trending_pools';
    const discovery = await this.cg.fetchPoolsByFeed(feed, params.forceRefresh);

    if (discovery.status !== 'success') {
      return {
        status: discovery.status,
        items: [],
        isStaleCache: discovery.isStaleCache,
        isDemoFixture: false,
        rateLimitRemaining: discovery.rateLimitRemaining,
        errorMessage: discovery.errorMessage,
        lastUpdatedMs: discovery.fetchedAtMs,
      };
    }

    const byMint = new Map<string, { raw: RawDiscoveredPool; pools: PoolMetrics[] }>();
    for (const entry of discovery.pools) {
      const existing = byMint.get(entry.mint);
      if (existing) {
        existing.pools.push(entry.pool);
      } else {
        byMint.set(entry.mint, { raw: entry, pools: [entry.pool] });
      }
    }

    const candidates = Array.from(byMint.values()).slice(0, limit);
    const items = await Promise.all(
      candidates.map(async ({ raw, pools }) => {
        const onchain = await this.rpc.inspectMint(raw.mint);
        return this.buildTokenItem(
          raw.mint,
          raw.symbol,
          raw.name,
          pools,
          onchain,
          discovery.isStaleCache,
          discovery.fetchedAtMs,
          raw.logoUrl,
        );
      }),
    );

    const filtered = this.filterAndSort(items, category, search);
    return {
      status: filtered.length > 0 ? 'success' : 'empty',
      items: filtered,
      isStaleCache: discovery.isStaleCache,
      isDemoFixture: false,
      rateLimitRemaining: discovery.rateLimitRemaining,
      errorMessage: discovery.errorMessage,
      lastUpdatedMs: discovery.fetchedAtMs,
    };
  }

  async inspectByMint(mint: string, forceRefresh = false): Promise<SolanaMarketToken | null> {
    const trimmed = mint.trim();
    if (!isValidSolanaMint(trimmed)) return null;

    if (this.demoMode) {
      const hit = DEMO_FIXTURES.find((f) => f.mint === trimmed);
      const now = Date.now();
      if (hit) {
        return this.buildTokenItem(
          hit.mint,
          hit.symbol,
          hit.name,
          [hit.pool],
          { ...hit.onchain, fetchedAtMs: now },
          false,
          now,
        );
      }
      return this.buildTokenItem(
        trimmed,
        trimmed.slice(0, 5).toUpperCase(),
        'Custom Solana Mint (Demo Mode)',
        [],
        {
          mint: trimmed,
          validAddress: true,
          existsOnChain: false,
          tokenProgram: 'unknown',
          programId: null,
          decimals: null,
          supplyRaw: null,
          supplyFormatted: null,
          mintAuthority: null,
          freezeAuthority: null,
          isInitialized: null,
          extensions: [],
          rpcEndpointUsed: 'demo-fixture',
          fetchedAtMs: now,
          source: 'unavailable',
          error: 'Mint not present in offline demo dataset',
        },
        false,
        now,
      );
    }

    const [poolsRes, onchain] = await Promise.all([
      this.cg.fetchTokenPools(trimmed, forceRefresh),
      this.rpc.inspectMint(trimmed),
    ]);

    const first = poolsRes.pools[0];
    const pools = poolsRes.pools.map((p) => p.pool);
    return this.buildTokenItem(
      trimmed,
      first?.symbol || trimmed.slice(0, 5).toUpperCase(),
      first?.name || 'Solana SPL Token',
      pools,
      onchain,
      poolsRes.isStaleCache,
      poolsRes.fetchedAtMs,
      first?.logoUrl,
    );
  }

  private filterAndSort(items: SolanaMarketToken[], category: MarketCategory, search: string): SolanaMarketToken[] {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (category === 'new' && item.ageHours !== null && item.ageHours > 168 && this.demoMode && item.category !== 'new') {
        return false;
      }
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.mint.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      if (category === 'new') return (a.ageHours ?? 999_999) - (b.ageHours ?? 999_999);
      if (category === 'volume') return (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0);
      if (category === 'liquidity') return (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0);
      if (category === 'trending') return (b.priceChange24hPct ?? -999) - (a.priceChange24hPct ?? -999);
      return (b.volume24hUsd ?? 0) - (a.volume24hUsd ?? 0);
    });
  }
}
