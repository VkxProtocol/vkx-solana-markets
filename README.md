# VKX Solana Markets & Alpha

**Solana Long-Tail token discovery, CoinGecko/GeckoTerminal market intelligence, direct Solana RPC mint verification, and explainable CryptoShield risk scoring.**

- **Live Demo:** https://markets.vkxtech.com.br
- **Demo Video:** https://youtu.be/e50QQvCNzi0
- **Official Website:** https://vkxtech.com.br
- **X (Twitter):** https://x.com/vkxtech

> *Market data provided by [CoinGecko](https://www.coingecko.com/).*

## What was built for the CoinGecko "Long Tail" API Hackathon

VKX Wallet already operated a multi-chain discovery UI (`InvestmentsScreen.tsx`, `marketAlphaService.ts`) and an on-chain OHLCV proxy (`chartDataService.ts`). For the CoinGecko Long Tail Hackathon, this standalone module introduces **new Solana-specific capabilities** built strictly as an independent, verifiable package:

1. **Dedicated CoinGecko & GeckoTerminal Solana Discovery Client (`CoinGeckoSolanaClient`)**:
   - Queries `/onchain/networks/solana/new_pools`, `/trending_pools`, `/tokens/{mint}`, `/tokens/{mint}/pools`, and `/pools/{pool}/ohlcv/{timeframe}` with CoinGecko Analyst/Pro (`x-cg-pro-api-key`) and Demo (`x-cg-demo-api-key`) key support plus public GeckoTerminal fallback.
   - Sliding-window rate limiter, bounded LRU TTL cache with stale-while-error resilience on HTTP 429, and explicit expiration-fallback handling.
2. **Strict Source Provenance Separation**:
   - Market metrics (price, 24h volume, liquidity, FDV, pool age) are explicitly tagged `coingecko` or `geckoterminal`.
   - On-chain authority checks (SPL Token vs Token-2022 program ID, decimals, supply, `mintAuthority`, `freezeAuthority`, Token-2022 extensions) are queried directly from Solana JSON-RPC (`SolanaOnchainInspector`) and tagged `solana_rpc`.
3. **Explainable CryptoShield Scorer (`evaluateSolanaCryptoShield`)**:
   - Produces an auditable 0–100 risk score with per-factor weights (`factors[]`), `dataCompleteness` (`complete | partial | insufficient`), and `missingFields[]`.
   - Incomplete data or unverified RPC state never upgrades to `low` risk.
4. **Responsive Demo Web UI (`src/server.ts` + `src/web/index.html`)**:
   - Filter by All / New Pools / Trending / Top Volume / Liquidity, inspect any Solana mint address, connect Phantom/Solflare read-only, review score breakdown, and surface explicit CoinGecko attribution.

## Live Screenshots

### 1. Live Markets & Token-2022 CryptoShield Inspection
![Live Solana Markets Discovery and Token-2022 Risk Breakdown](docs/screenshots/live_01_all_markets.png)

### 2. Live New Pools & Incomplete-Telemetry Flagging
![Live New Solana Pools with Missing Field Flagging](docs/screenshots/live_02_new_pools.png)

### 3. Direct Mint Inspection (`JUP` via CoinGecko Analyst + Solana Mainnet RPC)
![Live Jupiter Mint Inspection Combining CoinGecko and Solana RPC](docs/screenshots/live_04_mint_inspect_jup.png)

## Hackathon Development Timeline

This section explicitly separates preexisting VKX Wallet infrastructure from new work developed during the CoinGecko "Long Tail" Solana Hackathon window:

### Preexisting VKX Technologies Baseline (Prior to Dec 1, 2026)
- Internal VKX Wallet mobile discovery patterns (`marketAlphaService.ts`, `marketCatalog.ts`, `chartDataService.ts`, `tokenSecurity.ts`, `solanaScanner.ts`) and private multi-chain infrastructure, all remaining proprietary inside the main VKX Wallet repository.

### Dec 1, 2026 — Hackathon Build & Extraction (`0.1.0`)
- Designed and built the standalone `vkx-solana-markets` TypeScript architecture (`CoinGeckoSolanaClient`, `SolanaOnchainInspector` with SPL & Token-2022 extension checks, upgraded explainable `evaluateSolanaCryptoShield` with `dataCompleteness` and `missingFields`, `BoundedTtlCache`, `SlidingWindowRateLimiter`, and responsive dashboard).
- Configured `.env.example` / `.env.local` isolation, CoinGecko Analyst header (`x-cg-pro-api-key`) & expiration-resilient fallback logic, HTTP security headers / rate limiting, and passed `8/8` local unit, integration, and server tests.

### Dec 2, 2026 — Live Analyst API Validation, Public Repo & Isolated Demo Release
- Validated live read calls against CoinGecko Analyst Pro infrastructure (`https://pro-api.coingecko.com/api/v3`: `/key` HTTP 200, `new_pools`, `trending_pools`, `tokens/{mint}`, `tokens/{mint}/pools`, `ohlcv/hour`, zero HTTP 429s) paired with live Solana Mainnet RPC verification.
- Resolved standalone `@types/node` + `package-lock.json`, applied **Apache-2.0** (`VKX Technologies LTDA`), published `VkxProtocol/vkx-solana-markets` with green GitHub Actions (`CI` + `Security Scan`), deployed the isolated live HTTPS demo at `https://markets.vkxtech.com.br`, recorded the live walkthrough video (`https://youtu.be/e50QQvCNzi0`), and finalized CoinGecko attribution & documentation.

## Quickstart

```bash
npm ci --ignore-scripts
npm run typecheck
npm run build
npm test
npm run verify:public

# Start interactive demo (offline reproducible fixture mode)
npm run demo:server -- --demo

# Or live mode with CoinGecko Analyst / Demo key
COINGECKO_API_KEY=your_key COINGECKO_API_PLAN=analyst npm run demo:server
```

## Licensing

Licensed under the **Apache License, Version 2.0** (`Copyright 2026 VKX Technologies LTDA`) strictly for this standalone sanitized package. See [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE), and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md). VKX Wallet's main mobile application, backend proxies, and curated internal lists remain proprietary.
