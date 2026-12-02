export type MarketCategory = 'all' | 'new' | 'trending' | 'volume' | 'liquidity';

export type MarketSourceTag = 'coingecko' | 'geckoterminal' | 'demo_fixture';
export type OnchainSourceTag = 'solana_rpc' | 'unavailable' | 'demo_fixture';

export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical' | 'unverified';
export type ContractSecurityStatus = 'verified_safe' | 'warning' | 'honeypot' | 'unverified';
export type DataCompleteness = 'complete' | 'partial' | 'insufficient';

export interface PoolMetrics {
  poolAddress: string;
  dexId: string;
  baseSymbol: string;
  quoteSymbol: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  priceChange1hPct: number | null;
  fdvUsd: number | null;
  poolCreatedAtMs: number | null;
  ageHours: number | null;
  source: MarketSourceTag;
}

export interface OnchainMintMetadata {
  mint: string;
  validAddress: boolean;
  existsOnChain: boolean;
  tokenProgram: 'spl-token' | 'token-2022' | 'unknown';
  programId: string | null;
  decimals: number | null;
  supplyRaw: string | null;
  supplyFormatted: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isInitialized: boolean | null;
  extensions: string[];
  rpcEndpointUsed: string | null;
  fetchedAtMs: number;
  source: OnchainSourceTag;
  error?: string;
}

export interface ScoreFactor {
  code: string;
  label: string;
  delta: number;
  severity: 'positive' | 'neutral' | 'warning' | 'critical';
  source: 'coingecko' | 'geckoterminal' | 'solana_rpc' | 'cryptoshield';
}

export interface CryptoShieldAssessment {
  contractSecurity: ContractSecurityStatus;
  riskLevel: RiskLevel;
  riskScore: number; // 0 = lowest observed risk, 100 = critical
  dataCompleteness: DataCompleteness;
  missingFields: string[];
  riskReasons: string[];
  factors: ScoreFactor[];
  securityNote: string;
}

export interface ProvenanceSummary {
  marketDataSource: MarketSourceTag;
  onchainDataSource: OnchainSourceTag;
  securityEngine: 'vkx-cryptoshield';
  isDemoFixture: boolean;
  fetchedAtMs: number;
  isStaleCache: boolean;
}

export interface SolanaMarketToken {
  mint: string;
  symbol: string;
  name: string;
  category: MarketCategory;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  priceChange1hPct: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  fdvUsd: number | null;
  poolCreatedAtMs: number | null;
  ageHours: number | null;
  primaryPool: PoolMetrics | null;
  pools: PoolMetrics[];
  onchain: OnchainMintMetadata;
  security: CryptoShieldAssessment;
  provenance: ProvenanceSummary;
  logoUrl?: string;
}

export interface DiscoveryResponse {
  status: 'success' | 'rate_limited' | 'network_error' | 'empty';
  items: SolanaMarketToken[];
  isStaleCache: boolean;
  isDemoFixture: boolean;
  rateLimitRemaining?: number;
  errorMessage?: string;
  lastUpdatedMs: number;
}

export interface OhlcvCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
