# Architecture — VKX Solana Markets & Alpha

```text
+---------------------------------------------------------------+
|                Responsive Demo UI (src/web/index.html)        |
|   Category Filters | Mint Search | CryptoShield Drawer        |
+------------------------------+--------------------------------+
                               | HTTP /api/markets, /api/token/:mint
                               v
+---------------------------------------------------------------+
|             SolanaMarketsService (src/marketsService.ts)      |
|  - Orchestrates off-chain market discovery + on-chain RPC     |
|  - Enforces strict ProvenanceSummary per token                |
+---------------+-------------------------------+---------------+
                |                               |
                v                               v
+-------------------------------+  +----------------------------+
| CoinGeckoSolanaClient         |  | SolanaOnchainInspector     |
| - /onchain/networks/solana/*  |  | - @solana/web3.js RPC pool |
| - GeckoTerminal fallback      |  | - SPL vs Token-2022 check  |
| - SlidingWindowRateLimiter    |  | - mintAuthority / freeze   |
| - BoundedTtlCache (LRU+Stale) |  | - Failover on 429/5xx      |
+---------------+---------------+  +-------------+--------------+
                |                                |
                +---------------+----------------+
                                v
               +---------------------------------+
               | evaluateSolanaCryptoShield      |
               | - Explainable factors + deltas  |
               | - dataCompleteness & missing    |
               +---------------------------------+
```

## Design Invariants
1. **Zero fabricated market data:** Network errors or HTTP 429 never produce `0` price/volume or synthetic candles; stale cache is explicitly marked `isStaleCache: true`, and demo mode is marked `isDemoFixture: true`.
2. **No conflated sources:** Off-chain indexers (`coingecko`, `geckoterminal`) and direct RPC (`solana_rpc`) are stored in separate structs and tagged on every factor.
3. **Fail-closed safety:** Missing `onchain` data or unverified liquidity prevents a `low` risk verdict.
