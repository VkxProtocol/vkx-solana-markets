# Security Policy — `vkx-solana-markets`

## Scope
This package is a read-only market discovery, on-chain mint inspection, and explainable risk-scoring SDK/demo. It **never** stores private keys, recovery phrases, or executes swaps/transfers.

## Threat Mitigations
- **Address validation:** `isValidSolanaMint` decodes 32-byte `PublicKey` instances via `@solana/web3.js` instead of relying solely on Base58 regex.
- **Prompt / XSS safety in web UI:** Only structured JSON metrics are rendered; no untrusted HTML is executed from token names/descriptions in server endpoints.
- **Rate-limit & RPC exhaustion protection:** `SlidingWindowRateLimiter` and `BoundedTtlCache` cap upstream calls; `SolanaOnchainInspector` applies per-request `AbortController` timeouts and multi-RPC failover.
- **Secret isolation:** CoinGecko API keys are read strictly from environment variables (`COINGECKO_API_KEY`) on the server side and never exposed to browser JS.

## Reporting Vulnerabilities
Report security issues privately to `security@vkxtech.com.br` before public disclosure.
