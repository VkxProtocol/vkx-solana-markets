# Third-Party Notices

This standalone module depends on the following third-party open-source packages (installed separately via `npm`, not vendored in this repository):

| Package | License | Role |
| --- | --- | --- |
| `@solana/web3.js` | MIT | Solana JSON-RPC client and `PublicKey` validation |
| `@types/node` | MIT | Node.js TypeScript definitions (devDependency) |
| `typescript` | Apache-2.0 | Type checking and compilation (devDependency) |
| `tsx` | MIT | TypeScript execution for local CLI/tests (devDependency) |

External API integrations (optional at runtime, configured via `.env`):
- **CoinGecko API / GeckoTerminal API** — market/pool discovery and OHLCV data.
- **Solana JSON-RPC** — on-chain mint account state verification.
