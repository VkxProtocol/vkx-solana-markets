# VKX Solana Markets & Alpha

**Solana Long-Tail token discovery, CoinGecko/GeckoTerminal market intelligence, direct Solana RPC mint verification, and explainable CryptoShield risk scoring.**

## What was built for the CoinGecko "Long Tail" API Hackathon

VKX Wallet already operated a multi-chain discovery UI (`InvestmentsScreen.tsx`, `marketAlphaService.ts`) and an on-chain OHLCV proxy (`chartDataService.ts`). For the CoinGecko Long Tail Hackathon, this standalone module introduces **new Solana-specific capabilities** built strictly as an independent, verifiable package:

1. **Dedicated CoinGecko & GeckoTerminal Solana Discovery Client (`CoinGeckoSolanaClient`)**:
   - Queries `/onchain/networks/solana/new_pools`, `/trending_pools`, `/tokens/{mint}/pools`, and `/pools/{pool}/ohlcv/{timeframe}` with CoinGecko Demo/Pro key support (`x-cg-demo-api-key` / `x-cg-pro-api-key`) and public GeckoTerminal fallback.
   - Sliding-window rate limiter + bounded LRU TTL cache with stale-while-error resilience on HTTP 429.
2. **Strict Source Provenance Separation**:
   - Market metrics (price, 24h volume, liquidity, FDV, pool age) are explicitly tagged `coingecko` or `geckoterminal`.
   - On-chain authority checks (SPL Token vs Token-2022 program ID, decimals, supply, `mintAuthority`, `freezeAuthority`, Token-2022 extensions) are queried directly from Solana JSON-RPC (`SolanaOnchainInspector`) and tagged `solana_rpc`.
3. **Explainable CryptoShield Scorer (`evaluateSolanaCryptoShield`)**:
   - Produces an auditable 0–100 risk score with per-factor weights (`factors[]`), `dataCompleteness` (`complete | partial | insufficient`), and `missingFields[]`.
   - Incomplete data or unverified RPC state never upgrades to `low` risk.
4. **Responsive Demo Web UI (`src/server.ts` + `src/web/index.html`)**:
   - Filter by All / New Pools / Trending / Top Volume / Liquidity, inspect any Solana mint address, connect Phantom/Solflare read-only, and review score breakdown.

## Quickstart

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
npm run verify:public

# Start interactive demo (offline reproducible fixture mode)
npm run demo:server -- --demo

# Or live mode with optional CoinGecko API key
COINGECKO_API_KEY=your_key npm run demo:server
```

## Licensing

Licensed under the **Apache License, Version 2.0** (`Copyright 2026 VKX Technologies LTDA`) strictly for this standalone sanitized package. See [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE), and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md). VKX Wallet's main mobile application, backend proxies, and curated internal lists remain proprietary.
