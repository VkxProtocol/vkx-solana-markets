import type {
  ContractSecurityStatus,
  CryptoShieldAssessment,
  DataCompleteness,
  OnchainMintMetadata,
  PoolMetrics,
  RiskLevel,
  ScoreFactor,
} from '../types.js';

// Canonical well-known Solana mints (wrapped SOL, USDC, USDT, RAY, JUP)
const CURATED_SOLANA_MINTS = new Set<string>([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
]);

export interface RiskEvaluationInput {
  mint: string;
  pool: PoolMetrics | null;
  onchain: OnchainMintMetadata;
  isKnownScam?: boolean;
  scamReason?: string;
}

/**
 * Explainable VKX CryptoShield scorer adapted for Solana SPL & Token-2022 assets.
 *
 * Security invariants preserved from VKX Wallet (`marketAlphaService.ts`):
 * - High liquidity or token age NEVER alone upgrades an unverified mint to "low" risk.
 * - Missing market or on-chain fields are explicitly flagged in `missingFields` and `dataCompleteness`.
 * - Active mintAuthority, active freezeAuthority, or risky Token-2022 extensions add auditable penalties.
 */
export function evaluateSolanaCryptoShield(input: RiskEvaluationInput): CryptoShieldAssessment {
  const factors: ScoreFactor[] = [];
  const missingFields: string[] = [];

  if (!input.onchain.validAddress) {
    return {
      contractSecurity: 'honeypot',
      riskLevel: 'critical',
      riskScore: 100,
      dataCompleteness: 'insufficient',
      missingFields: ['valid_mint_address'],
      riskReasons: ['Invalid Solana mint address format'],
      factors: [
        {
          code: 'INVALID_MINT',
          label: 'Invalid Solana mint public key',
          delta: 100,
          severity: 'critical',
          source: 'cryptoshield',
        },
      ],
      securityNote: 'Critical: invalid Solana mint identifier.',
    };
  }

  if (input.isKnownScam) {
    return {
      contractSecurity: 'honeypot',
      riskLevel: 'critical',
      riskScore: 100,
      dataCompleteness: input.onchain.source === 'solana_rpc' ? 'complete' : 'partial',
      missingFields,
      riskReasons: [input.scamReason || 'Flagged as malicious or confirmed scam token'],
      factors: [
        {
          code: 'KNOWN_SCAM',
          label: input.scamReason || 'Confirmed scam or malicious mint',
          delta: 100,
          severity: 'critical',
          source: 'cryptoshield',
        },
      ],
      securityNote: 'Critical risk: confirmed malicious token. Do not interact.',
    };
  }

  // Track missing data transparently
  if (input.onchain.source === 'unavailable') missingFields.push('onchain_mint_account');
  if (input.pool === null) {
    missingFields.push('market_pool');
  } else {
    if (input.pool.liquidityUsd === null) missingFields.push('liquidity_usd');
    if (input.pool.volume24hUsd === null) missingFields.push('volume_24h_usd');
    if (input.pool.priceUsd === null) missingFields.push('price_usd');
    if (input.pool.ageHours === null) missingFields.push('pool_age');
  }

  const dataCompleteness: DataCompleteness =
    input.onchain.source === 'unavailable' && input.pool === null
      ? 'insufficient'
      : missingFields.length === 0
      ? 'complete'
      : 'partial';

  if (input.onchain.source === 'solana_rpc' && !input.onchain.existsOnChain) {
    return {
      contractSecurity: 'unverified',
      riskLevel: 'critical',
      riskScore: 95,
      dataCompleteness: 'partial',
      missingFields,
      riskReasons: ['Mint account does not exist on the queried Solana cluster'],
      factors: [
        {
          code: 'MINT_NOT_FOUND',
          label: 'Mint account missing on Solana RPC',
          delta: 95,
          severity: 'critical',
          source: 'solana_rpc',
        },
      ],
      securityNote: 'Mint account not found on chain.',
    };
  }

  if (dataCompleteness === 'insufficient') {
    return {
      contractSecurity: 'unverified',
      riskLevel: 'unverified',
      riskScore: 60,
      dataCompleteness,
      missingFields,
      riskReasons: ['Both on-chain mint verification and market pool telemetry are unavailable'],
      factors: [
        {
          code: 'INSUFFICIENT_DATA',
          label: 'Missing on-chain and market pool telemetry',
          delta: 60,
          severity: 'warning',
          source: 'cryptoshield',
        },
      ],
      securityNote: 'Unverified: insufficient data to confirm mint safety.',
    };
  }

  let score = 25;
  let contractSecurity: ContractSecurityStatus = 'verified_safe';
  const isCurated = CURATED_SOLANA_MINTS.has(input.mint);
  const marketSrc = input.pool?.source === 'coingecko' ? 'coingecko' : 'geckoterminal';

  // On-chain mint authority & freeze authority checks (Solana-specific)
  if (input.onchain.source === 'solana_rpc' || input.onchain.source === 'demo_fixture') {
    if (input.onchain.mintAuthority) {
      score += 22;
      contractSecurity = 'warning';
      factors.push({
        code: 'MINT_AUTHORITY_ACTIVE',
        label: `Mint authority is active (${input.onchain.mintAuthority.slice(0, 6)}...) — supply can be inflated`,
        delta: 22,
        severity: 'warning',
        source: 'solana_rpc',
      });
    } else {
      score -= 8;
      factors.push({
        code: 'MINT_AUTHORITY_RENOUNCED',
        label: 'Mint authority is revoked (fixed supply)',
        delta: -8,
        severity: 'positive',
        source: 'solana_rpc',
      });
    }

    if (input.onchain.freezeAuthority) {
      score += 20;
      contractSecurity = 'warning';
      factors.push({
        code: 'FREEZE_AUTHORITY_ACTIVE',
        label: `Freeze authority is active (${input.onchain.freezeAuthority.slice(0, 6)}...) — holder accounts can be frozen`,
        delta: 20,
        severity: 'warning',
        source: 'solana_rpc',
      });
    } else {
      score -= 5;
      factors.push({
        code: 'FREEZE_AUTHORITY_NONE',
        label: 'Freeze authority is disabled',
        delta: -5,
        severity: 'positive',
        source: 'solana_rpc',
      });
    }

    if (input.onchain.tokenProgram === 'token-2022') {
      const riskyExts = input.onchain.extensions.filter((e) =>
        /permanentDelegate|transferHook|transferFeeConfig|defaultAccountState/i.test(e),
      );
      if (riskyExts.length > 0) {
        score += 25;
        contractSecurity = 'warning';
        factors.push({
          code: 'TOKEN_2022_RISK_EXTENSIONS',
          label: `Token-2022 extensions detected: ${riskyExts.join(', ')}`,
          delta: 25,
          severity: 'warning',
          source: 'solana_rpc',
        });
      }
    }
  } else {
    score += 15;
    contractSecurity = 'unverified';
    factors.push({
      code: 'ONCHAIN_RPC_UNAVAILABLE',
      label: 'On-chain mint/freeze authority could not be verified via RPC',
      delta: 15,
      severity: 'warning',
      source: 'cryptoshield',
    });
  }

  // Market liquidity, volume, and age checks (CoinGecko / GeckoTerminal)
  if (input.pool) {
    if (input.pool.liquidityUsd === null) {
      score += 12;
      factors.push({
        code: 'MISSING_LIQUIDITY',
        label: 'Pool liquidity unavailable',
        delta: 12,
        severity: 'warning',
        source: marketSrc,
      });
    } else if (input.pool.liquidityUsd < 50_000) {
      score += 30;
      contractSecurity = contractSecurity === 'verified_safe' ? 'warning' : contractSecurity;
      factors.push({
        code: 'LOW_LIQUIDITY',
        label: `Low pool liquidity ($${Math.round(input.pool.liquidityUsd).toLocaleString('en-US')} < $50k) — high slippage/rug risk`,
        delta: 30,
        severity: 'warning',
        source: marketSrc,
      });
    } else if (input.pool.liquidityUsd < 250_000) {
      score += 10;
      factors.push({
        code: 'MODERATE_LIQUIDITY',
        label: 'Moderate decentralized pool liquidity ($50k–$250k)',
        delta: 10,
        severity: 'neutral',
        source: marketSrc,
      });
    } else if (input.pool.liquidityUsd >= 1_000_000) {
      score -= 8;
      factors.push({
        code: 'DEEP_LIQUIDITY',
        label: 'Deep pool liquidity (>= $1M)',
        delta: -8,
        severity: 'positive',
        source: marketSrc,
      });
    }

    if (input.pool.ageHours !== null) {
      if (input.pool.ageHours < 24) {
        score += 20;
        factors.push({
          code: 'NEW_POOL_24H',
          label: 'Pool created less than 24h ago — elevated early volatility',
          delta: 20,
          severity: 'warning',
          source: marketSrc,
        });
      } else if (input.pool.ageHours < 72) {
        score += 8;
        factors.push({
          code: 'RECENT_POOL_72H',
          label: 'Pool created less than 72h ago',
          delta: 8,
          severity: 'neutral',
          source: marketSrc,
        });
      }
    }
  }

  const normalizedScore = Math.max(0, Math.min(100, score));
  let riskLevel: RiskLevel = 'moderate';

  if (contractSecurity === 'unverified' && input.onchain.source === 'unavailable') {
    riskLevel = normalizedScore >= 65 ? 'high' : 'unverified';
  } else if (normalizedScore >= 65) {
    riskLevel = 'high';
  } else if (
    normalizedScore <= 25 &&
    (isCurated || (input.onchain.existsOnChain && !input.onchain.mintAuthority && !input.onchain.freezeAuthority))
  ) {
    riskLevel = 'low';
  }

  return {
    contractSecurity,
    riskLevel,
    riskScore: normalizedScore,
    dataCompleteness,
    missingFields,
    riskReasons: factors.map((f) => f.label),
    factors,
    securityNote:
      riskLevel === 'low'
        ? 'Low relative risk across on-chain authority and liquidity checks. Not an absolute guarantee.'
        : 'Explainable automated assessment by VKX CryptoShield combining CoinGecko/GeckoTerminal and Solana RPC state.',
  };
}
