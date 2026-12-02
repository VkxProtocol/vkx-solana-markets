# Changelog

## 0.1.0 — 2026-12-01
- Initial standalone extraction from VKX Wallet (`marketAlphaService.ts`, `chartDataService.ts`, `tokenSecurity.ts`).
- Added dedicated `CoinGeckoSolanaClient` for Solana new/trending/token pools and OHLCV with sliding-window rate limiter and stale LRU cache.
- Added `SolanaOnchainInspector` for SPL Token vs Token-2022 program ID, `mintAuthority`, `freezeAuthority`, and RPC failover.
- Upgraded `evaluateSolanaCryptoShield` with `dataCompleteness`, `missingFields`, and per-factor provenance breakdown.
- Added responsive web dashboard (`src/server.ts` + `src/web/index.html`) and Playwright demo automation.
