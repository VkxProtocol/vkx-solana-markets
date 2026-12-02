# Demo & Safe Public Deployment Guide — VKX Solana Markets & Alpha

> **Security Rule:** Never expose CoinGecko Pro keys, internal VKX RPC proxies (`rpc.vkxtech.com.br` tokens), Firebase credentials, or customer portfolios in public demo deployments.

## Option 1: Reproducible Offline Fixture Mode (No API Key Required)
```bash
npm ci --ignore-scripts
npm run demo:server -- --demo
# Open http://127.0.0.1:4171
```
An amber banner clearly labels `DEMO DATASET — OFFLINE FIXTURE`.

## Option 2: Live CoinGecko + Public Solana Mainnet RPC
```bash
COINGECKO_API_KEY=your_demo_key COINGECKO_API_TIER=demo SOLANA_RPC_URLS=https://api.mainnet-beta.solana.com npm run demo:server
# Open http://127.0.0.1:4171
```

## Safe Public Hosting (Optional Showcase)
- Deploy ONLY this standalone package (`HOST=0.0.0.0`, `PORT=4171`, `VKX_DEMO_MODE=true` for zero-secret deterministic demo, or a rate-limited CoinGecko Demo key injected solely via cloud secret env).
- Zero persistent database, zero customer keys, read-only Phantom/Solflare wallet connection notice cleanly separated from custody.
