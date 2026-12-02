import { BoundedTtlCache, SlidingWindowRateLimiter } from '../cache/ttlCache.js';
import type { CoinGeckoPlan } from '../config/env.js';
import type { MarketSourceTag, OhlcvCandle, PoolMetrics } from '../types.js';

export interface CoinGeckoClientConfig {
  apiKey?: string;
  plan?: CoinGeckoPlan;
  tier?: 'demo' | 'pro';
  coingeckoBaseUrl?: string;
  geckoTerminalBaseUrl?: string;
  expiresAtIso?: string;
  timeoutMs?: number;
  maxRequestsPerMinute?: number;
  cacheTtlMs?: number;
  fetchImpl?: typeof fetch;
}

export interface ApiUsageTelemetry {
  plan: CoinGeckoPlan;
  apiKeyConfigured: boolean;
  coingeckoBaseUrl: string;
  expiresAtIso?: string;
  planFallbackActive: boolean;
  limitationNote?: string;
  totalCoingeckoRequests: number;
  totalGeckoTerminalFallbacks: number;
  cacheHits: number;
  staleFallbackHits: number;
  http429Count: number;
  authRejectedCount: number;
  rateLimitRemaining: number;
  lastCoingeckoStatus: number | null;
}

export interface RawDiscoveredPool {
  mint: string;
  symbol: string;
  name: string;
  logoUrl?: string;
  pool: PoolMetrics;
  source: MarketSourceTag;
}

export interface MarketDiscoveryFetchResult {
  pools: RawDiscoveredPool[];
  status: 'success' | 'rate_limited' | 'network_error' | 'empty';
  source: MarketSourceTag;
  isStaleCache: boolean;
  rateLimitRemaining: number;
  errorMessage?: string;
  fetchedAtMs: number;
}

const SOLANA_QUOTE_MINTS = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
]);

function parseNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function stripNetworkPrefix(id: unknown): string {
  const raw = String(id ?? '').trim();
  const idx = raw.indexOf('_');
  return idx >= 0 ? raw.slice(idx + 1) : raw;
}

/**
 * CoinGecko + GeckoTerminal client specialized for Solana Long-Tail markets.
 * Adapted from VKX Wallet's `chartDataService.ts` and `onchainChartProxy.js`
 * with explicit provenance tagging, sliding-window rate limiting, and stale fallback.
 */
export class CoinGeckoSolanaClient {
  private readonly apiKey: string;
  private readonly plan: CoinGeckoPlan;
  private readonly cgBaseUrl: string;
  private readonly gtBaseUrl: string;
  private readonly expiresAtIso?: string;
  private readonly timeoutMs: number;
  private readonly cacheTtlMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly cache = new BoundedTtlCache<any>(400);
  private readonly limiter: SlidingWindowRateLimiter;

  private totalCoingeckoRequests = 0;
  private totalGeckoTerminalFallbacks = 0;
  private cacheHits = 0;
  private staleFallbackHits = 0;
  private http429Count = 0;
  private authRejectedCount = 0;
  private lastCoingeckoStatus: number | null = null;
  private planFallbackActive = false;
  private limitationNote?: string;

  constructor(cfg: CoinGeckoClientConfig = {}) {
    this.apiKey = (cfg.apiKey ?? '').trim();
    this.plan = cfg.plan ?? (cfg.tier === 'pro' ? 'pro' : this.apiKey ? 'demo' : 'public');
    const usesProInfra = this.plan === 'analyst' || this.plan === 'pro';
    this.cgBaseUrl = (
      cfg.coingeckoBaseUrl ??
      (usesProInfra ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3')
    ).replace(/\/+$/, '');
    this.gtBaseUrl = (cfg.geckoTerminalBaseUrl ?? 'https://api.geckoterminal.com/api/v2').replace(/\/+$/, '');
    this.expiresAtIso = cfg.expiresAtIso;
    this.timeoutMs = cfg.timeoutMs ?? 8_000;
    this.cacheTtlMs = cfg.cacheTtlMs ?? 45_000;
    this.fetchFn = cfg.fetchImpl ?? fetch;
    const defaultRpm = usesProInfra ? 120 : 28;
    this.limiter = new SlidingWindowRateLimiter(cfg.maxRequestsPerMinute ?? defaultRpm, 60_000);

    if (this.expiresAtIso) {
      const exp = Date.parse(this.expiresAtIso);
      if (Number.isFinite(exp) && Date.now() > exp) {
        this.planFallbackActive = true;
        this.limitationNote = `Configured CoinGecko ${this.plan} key expired (${this.expiresAtIso}); using GeckoTerminal public fallback.`;
      }
    }
  }

  private usesProHeader(): boolean {
    return this.plan === 'analyst' || this.plan === 'pro';
  }

  private buildHeaders(useCoinGecko: boolean): Record<string, string> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (useCoinGecko && this.apiKey) {
      headers[this.usesProHeader() ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = this.apiKey;
    }
    return headers;
  }

  getUsageStats(): ApiUsageTelemetry {
    return {
      plan: this.plan,
      apiKeyConfigured: Boolean(this.apiKey),
      coingeckoBaseUrl: this.cgBaseUrl,
      expiresAtIso: this.expiresAtIso,
      planFallbackActive: this.planFallbackActive,
      limitationNote: this.limitationNote,
      totalCoingeckoRequests: this.totalCoingeckoRequests,
      totalGeckoTerminalFallbacks: this.totalGeckoTerminalFallbacks,
      cacheHits: this.cacheHits,
      staleFallbackHits: this.staleFallbackHits,
      http429Count: this.http429Count,
      authRejectedCount: this.authRejectedCount,
      rateLimitRemaining: this.limiter.remaining(),
      lastCoingeckoStatus: this.lastCoingeckoStatus,
    };
  }

  async pingKeyStatus(): Promise<{ ok: boolean; statusCode: number; endpoint: string; payload?: any; errorMessage?: string }> {
    const usePro = this.usesProHeader() && Boolean(this.apiKey);
    const endpoint = usePro ? '/key' : '/ping';
    const url = `${this.cgBaseUrl}${endpoint}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(url, {
        signal: controller.signal,
        headers: this.buildHeaders(Boolean(this.apiKey)),
      });
      this.lastCoingeckoStatus = res.status;
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          this.authRejectedCount += 1;
          this.planFallbackActive = true;
          this.limitationNote = `CoinGecko ${this.plan} key rejected (HTTP ${res.status}); using GeckoTerminal public fallback.`;
        }
        return { ok: false, statusCode: res.status, endpoint, errorMessage: `HTTP ${res.status}` };
      }
      const payload = await res.json();
      return { ok: true, statusCode: res.status, endpoint, payload };
    } catch (err: any) {
      return { ok: false, statusCode: 0, endpoint, errorMessage: String(err?.message ?? err) };
    } finally {
      clearTimeout(timer);
    }
  }

  private async getJsonWithFallback(
    cacheKey: string,
    cgPath: string,
    gtPath: string,
    forceRefresh = false,
  ): Promise<{
    ok: boolean;
    statusCode: number;
    data: any;
    source: MarketSourceTag;
    isStaleCache: boolean;
    errorMessage?: string;
    fetchedAtMs: number;
  }> {
    const now = Date.now();
    if (!forceRefresh) {
      const cached = this.cache.get(cacheKey, now);
      if (cached.hit && !cached.stale && cached.value) {
        this.cacheHits += 1;
        return {
          ok: true,
          statusCode: 200,
          data: cached.value.data,
          source: cached.value.source,
          isStaleCache: false,
          fetchedAtMs: cached.fetchedAtMs ?? now,
        };
      }
    }

    const candidates: Array<{ url: string; source: MarketSourceTag }> = [];
    if (this.apiKey && !this.planFallbackActive) {
      candidates.push({ url: `${this.cgBaseUrl}${cgPath}`, source: 'coingecko' });
    }
    candidates.push({ url: `${this.gtBaseUrl}${gtPath}`, source: 'geckoterminal' });

    let lastStatus = 0;
    let lastError = 'Upstream request failed';

    for (const candidate of candidates) {
      const quota = this.limiter.tryAcquire(Date.now());
      if (!quota.allowed) {
        lastStatus = 429;
        this.http429Count += 1;
        lastError = `Rate limit guard triggered locally (retry in ${Math.ceil(quota.retryAfterMs / 1000)}s)`;
        break;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        if (candidate.source === 'coingecko') this.totalCoingeckoRequests += 1;
        else if (this.apiKey) this.totalGeckoTerminalFallbacks += 1;

        const res = await this.fetchFn(candidate.url, {
          signal: controller.signal,
          headers: this.buildHeaders(candidate.source === 'coingecko'),
        });
        lastStatus = res.status;
        if (candidate.source === 'coingecko') this.lastCoingeckoStatus = res.status;

        if (candidate.source === 'coingecko' && (res.status === 401 || res.status === 403)) {
          this.authRejectedCount += 1;
          this.planFallbackActive = true;
          this.limitationNote = `CoinGecko ${this.plan} key rejected or expired (HTTP ${res.status}); serving GeckoTerminal public telemetry.`;
          lastError = `HTTP ${res.status} from coingecko`;
          continue;
        }

        if (res.status === 429) {
          this.http429Count += 1;
          lastError = `HTTP 429 from ${candidate.source}`;
          continue;
        }
        if (!res.ok) {
          lastError = `HTTP ${res.status} from ${candidate.source}`;
          continue;
        }

        const data = await res.json();
        const ts = Date.now();
        this.cache.set(cacheKey, { data, source: candidate.source }, this.cacheTtlMs, 15 * 60_000, ts);
        return {
          ok: true,
          statusCode: 200,
          data,
          source: candidate.source,
          isStaleCache: false,
          fetchedAtMs: ts,
        };
      } catch (err: any) {
        lastError = err?.name === 'AbortError' ? 'Request timed out' : String(err?.message ?? err);
      } finally {
        clearTimeout(timer);
      }
    }

    const stale = this.cache.get(cacheKey, Date.now());
    if (stale.hit && stale.value) {
      this.staleFallbackHits += 1;
      return {
        ok: true,
        statusCode: lastStatus || 200,
        data: stale.value.data,
        source: stale.value.source,
        isStaleCache: true,
        errorMessage: lastError,
        fetchedAtMs: stale.fetchedAtMs ?? Date.now(),
      };
    }

    return {
      ok: false,
      statusCode: lastStatus,
      data: null,
      source: this.apiKey && !this.planFallbackActive ? 'coingecko' : 'geckoterminal',
      isStaleCache: false,
      errorMessage: lastError,
      fetchedAtMs: Date.now(),
    };
  }

  private normalizePoolsPayload(payload: any, source: MarketSourceTag): RawDiscoveredPool[] {
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const included = Array.isArray(payload?.included) ? payload.included : [];
    const tokensById = new Map<string, any>();
    for (const inc of included) {
      if (inc?.type === 'token' && inc?.id) {
        tokensById.set(String(inc.id), inc.attributes ?? {});
      }
    }

    const now = Date.now();
    const results: RawDiscoveredPool[] = [];

    for (const row of rows) {
      const attrs = row?.attributes ?? {};
      const rels = row?.relationships ?? {};
      const baseId = rels?.base_token?.data?.id;
      const quoteId = rels?.quote_token?.data?.id;
      const dexId = stripNetworkPrefix(rels?.dex?.data?.id || 'solana-dex');

      const baseMint = stripNetworkPrefix(baseId);
      const quoteMint = stripNetworkPrefix(quoteId);
      const baseMeta = baseId ? tokensById.get(String(baseId)) : undefined;
      const quoteMeta = quoteId ? tokensById.get(String(quoteId)) : undefined;

      // Prefer non-stable / non-WSOL token as the discovered target when possible.
      const useQuoteAsTarget = SOLANA_QUOTE_MINTS.has(baseMint) && quoteMint && !SOLANA_QUOTE_MINTS.has(quoteMint);
      const targetMint = useQuoteAsTarget ? quoteMint : baseMint;
      const targetMeta = useQuoteAsTarget ? quoteMeta : baseMeta;

      if (!targetMint) continue;

      const pairName = String(attrs.name ?? '');
      const [leftSym = '', rightSym = ''] = pairName.split('/').map((s) => s.trim());
      const baseSymbol = String(baseMeta?.symbol || leftSym || targetMint.slice(0, 5)).toUpperCase();
      const quoteSymbol = String(quoteMeta?.symbol || rightSym || 'SOL').toUpperCase();
      const targetSymbol = useQuoteAsTarget ? quoteSymbol : baseSymbol;
      const targetName = String(targetMeta?.name || targetSymbol);

      const createdAtMs = attrs.pool_created_at ? Date.parse(String(attrs.pool_created_at)) : null;
      const validCreated = createdAtMs !== null && Number.isFinite(createdAtMs) ? createdAtMs : null;
      const ageHours = validCreated !== null ? Math.max(0, (now - validCreated) / 3_600_000) : null;

      const priceUsd = parseNumberOrNull(useQuoteAsTarget ? attrs.quote_token_price_usd : attrs.base_token_price_usd);
      const liquidityUsd = parseNumberOrNull(attrs.reserve_in_usd);
      const volume24hUsd = parseNumberOrNull(attrs.volume_usd?.h24);
      const priceChange24hPct = parseNumberOrNull(attrs.price_change_percentage?.h24);
      const priceChange1hPct = parseNumberOrNull(attrs.price_change_percentage?.h1);
      const fdvUsd = parseNumberOrNull(attrs.fdv_usd);

      results.push({
        mint: targetMint,
        symbol: targetSymbol,
        name: targetName,
        logoUrl: targetMeta?.image_url ? String(targetMeta.image_url) : undefined,
        source,
        pool: {
          poolAddress: stripNetworkPrefix(attrs.address || row.id),
          dexId,
          baseSymbol,
          quoteSymbol,
          priceUsd,
          liquidityUsd,
          volume24hUsd,
          priceChange24hPct,
          priceChange1hPct,
          fdvUsd,
          poolCreatedAtMs: validCreated,
          ageHours,
          source,
        },
      });
    }

    return results;
  }

  async fetchPoolsByFeed(feed: 'new_pools' | 'trending_pools', forceRefresh = false): Promise<MarketDiscoveryFetchResult> {
    const endpoint = `/networks/solana/${feed}?include=base_token,quote_token,dex&page=1`;
    const res = await this.getJsonWithFallback(
      `solana:${feed}`,
      `/onchain${endpoint}`,
      endpoint,
      forceRefresh,
    );

    if (!res.ok) {
      return {
        pools: [],
        status: res.statusCode === 429 ? 'rate_limited' : 'network_error',
        source: res.source,
        isStaleCache: false,
        rateLimitRemaining: this.limiter.remaining(),
        errorMessage: res.errorMessage,
        fetchedAtMs: res.fetchedAtMs,
      };
    }

    const pools = this.normalizePoolsPayload(res.data, res.source);
    return {
      pools,
      status: pools.length > 0 ? 'success' : 'empty',
      source: res.source,
      isStaleCache: res.isStaleCache,
      rateLimitRemaining: this.limiter.remaining(),
      errorMessage: res.errorMessage,
      fetchedAtMs: res.fetchedAtMs,
    };
  }

  async fetchTokenPools(mint: string, forceRefresh = false): Promise<MarketDiscoveryFetchResult> {
    const encoded = encodeURIComponent(mint.trim());
    const endpoint = `/networks/solana/tokens/${encoded}/pools?include=base_token,quote_token,dex&page=1`;
    const res = await this.getJsonWithFallback(
      `solana:token_pools:${mint.trim()}`,
      `/onchain${endpoint}`,
      endpoint,
      forceRefresh,
    );

    if (!res.ok) {
      return {
        pools: [],
        status: res.statusCode === 429 ? 'rate_limited' : 'network_error',
        source: res.source,
        isStaleCache: false,
        rateLimitRemaining: this.limiter.remaining(),
        errorMessage: res.errorMessage,
        fetchedAtMs: res.fetchedAtMs,
      };
    }

    const pools = this.normalizePoolsPayload(res.data, res.source);
    return {
      pools,
      status: pools.length > 0 ? 'success' : 'empty',
      source: res.source,
      isStaleCache: res.isStaleCache,
      rateLimitRemaining: this.limiter.remaining(),
      errorMessage: res.errorMessage,
      fetchedAtMs: res.fetchedAtMs,
    };
  }

  async fetchPoolOhlcv(
    poolAddress: string,
    timeframe: 'minute' | 'hour' | 'day' = 'hour',
    aggregate = 1,
    limit = 48,
  ): Promise<{ candles: OhlcvCandle[]; source: MarketSourceTag; isStaleCache: boolean; errorMessage?: string }> {
    const encoded = encodeURIComponent(poolAddress.trim());
    const endpoint = `/networks/solana/pools/${encoded}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}`;
    const res = await this.getJsonWithFallback(
      `solana:ohlcv:${poolAddress}:${timeframe}:${aggregate}:${limit}`,
      `/onchain${endpoint}`,
      endpoint,
    );

    if (!res.ok) {
      return { candles: [], source: res.source, isStaleCache: false, errorMessage: res.errorMessage };
    }

    const list = res.data?.data?.attributes?.ohlcv_list;
    if (!Array.isArray(list)) {
      return { candles: [], source: res.source, isStaleCache: res.isStaleCache };
    }

    const candles: OhlcvCandle[] = list
      .filter((row: unknown) => Array.isArray(row) && row.length >= 6)
      .map((row: any[]) => ({
        timestamp: Number(row[0]) * (Number(row[0]) < 1e12 ? 1000 : 1),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
      }))
      .filter((c) => Number.isFinite(c.timestamp) && Number.isFinite(c.close) && c.close > 0)
      .sort((a, b) => a.timestamp - b.timestamp);

    return { candles, source: res.source, isStaleCache: res.isStaleCache };
  }

  async fetchTokenInfo(mint: string, forceRefresh = false): Promise<{
    found: boolean;
    source: MarketSourceTag;
    name?: string;
    symbol?: string;
    priceUsd: number | null;
    fdvUsd: number | null;
    volume24hUsd: number | null;
    logoUrl?: string;
    isStaleCache: boolean;
    errorMessage?: string;
  }> {
    const encoded = encodeURIComponent(mint.trim());
    const endpoint = `/networks/solana/tokens/${encoded}`;
    const res = await this.getJsonWithFallback(
      `solana:token_info:${mint.trim()}`,
      `/onchain${endpoint}`,
      endpoint,
      forceRefresh,
    );
    if (!res.ok || !res.data?.data) {
      return {
        found: false,
        source: res.source,
        priceUsd: null,
        fdvUsd: null,
        volume24hUsd: null,
        isStaleCache: res.isStaleCache,
        errorMessage: res.errorMessage,
      };
    }
    const attrs = res.data.data.attributes ?? {};
    return {
      found: true,
      source: res.source,
      name: attrs.name ? String(attrs.name) : undefined,
      symbol: attrs.symbol ? String(attrs.symbol).toUpperCase() : undefined,
      priceUsd: parseNumberOrNull(attrs.price_usd),
      fdvUsd: parseNumberOrNull(attrs.fdv_usd),
      volume24hUsd: parseNumberOrNull(attrs.volume_usd?.h24),
      logoUrl: attrs.image_url ? String(attrs.image_url) : undefined,
      isStaleCache: res.isStaleCache,
    };
  }
}
