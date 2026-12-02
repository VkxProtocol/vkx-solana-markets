# IP & Licensing Matrix — VKX Solana Markets & Alpha

> **Pending Owner Approval:** No open-source license has been applied automatically to VKX proprietary assets.

| Asset / Layer | Hackathon / OSS Recommendation | Alternative | Remains Strictly Proprietary |
| --- | --- | --- | --- |
| **Standalone Discovery & Scoring Module** (`coingeckoClient.ts`, `solanaOnchain.ts`, `cryptoShieldScorer.ts`, `marketsService.ts`) | **Apache-2.0** (or **MIT**) strictly on standalone repo files | N/A (CoinGecko hackathon expects inspectable open repo) | Proprietary VKX internal risk feeds & full CryptoShield weights |
| **Interactive Web Demo & Fixtures** (`server.ts`, `web/`, `tests/`, `examples/`) | **Apache-2.0** / **MIT** | Match core module license | Production user telemetry & private RPC API keys |
| **VKX Wallet App & Commercial Backend** (`src/`, `Backend VPS/onchainChartProxy.js`, `InvestmentsScreen.tsx`, `MarketAlphaSection.tsx`) | **Not included — 100% Proprietary** | **Not included** | Mobile wallet UI, Firebase/Supabase stores, VPS proxies, commercial payment partners |

## MIT vs Apache-2.0
- **Apache-2.0 (Recommended):** Provides explicit patent grant + trademark protection (keeps `VKX` brand marks protected) while meeting hackathon OSS expectations.
- **MIT:** Simpler short notice if minimal compliance overhead is preferred.
