# Existing Work vs New Hackathon Development

This file explicitly distinguishes preexisting VKX Technologies assets from new engineering built for the grant/hackathon submission.

## Preexisting VKX Wallet Work (Adapted)
- Risk scoring pattern and incomplete-data guardrails from `src/services/marketAlphaService.ts` (`evaluateCryptoShieldRisk`).
- Cache/TTL and non-zero fallback principles from `src/services/marketData.ts` and `src/services/chartDataService.ts`.
- Strict Solana `PublicKey` validation and RPC failover pattern from `src/services/networks/solana.ts`.

## New Development for `vkx-solana-markets`
- Dedicated `CoinGeckoSolanaClient` targeting `/onchain/networks/solana/*` (`new_pools`, `trending_pools`, `tokens/{mint}/pools`, `ohlcv`) with sliding-window rate limiter and stale cache fallback.
- `SolanaOnchainInspector` inspecting live SPL Token vs Token-2022 `programId`, `mintAuthority`, `freezeAuthority`, supply, and extensions directly via JSON-RPC.
- Explicit per-attribute `ProvenanceSummary` separating CoinGecko/GeckoTerminal metrics from Solana RPC state.
- Upgraded `evaluateSolanaCryptoShield` with `dataCompleteness`, `missingFields`, and itemized `ScoreFactor` weights.
- Standalone responsive web UI (`src/server.ts`, `src/web/index.html`), automated integration/failover tests, and Playwright video capture script.
