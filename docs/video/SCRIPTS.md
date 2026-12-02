# Demo Video Scripts (60s / 120s / 180s) — VKX Solana Markets & Alpha

## Reproducible Demo Environment
- Command: `npm run demo:server -- --demo` (or live with `COINGECKO_API_KEY`)
- URL: `http://127.0.0.1:4171`
- Automated capture: `python scripts/record_demo.py`
- Compatible with synthetic TTS narration + English SRT (`docs/video/subtitles_en.srt`).

## Exact Screen Sequence
1. `0:00` — Home view (`All` tab): Solana discovery table + Demo/Live provenance badge.
2. `0:15` — Switch to `New Pools` tab: shows emerging pool (`MICRO`) sorted by pool age.
3. `0:30` — Switch to `All` and paste mint `7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU`: displays Token-2022 extensions, active mint/freeze authorities, and itemized CryptoShield breakdown.
4. `0:45` — Clear search and inspect `JUP` (`low` risk, revoked authorities) + click `Connect Solana Wallet`.

---

## 60-Second Script
### English Narration
- **0:00–0:15:** "Long-tail Solana tokens move fast, but traders rarely see where market numbers end and on-chain reality begins. This is VKX Solana Markets and Alpha, built for the CoinGecko Long Tail Hackathon."
- **0:15–0:30:** "Here we discover new and trending Solana pools using CoinGecko and GeckoTerminal APIs with sliding-window rate-limiting and stale-cache protection."
- **0:30–0:48:** "When we paste any Solana mint address, VKX queries Solana RPC directly and separates provenance: off-chain market metrics from CoinGecko versus on-chain SPL Token and Token-2022 mint and freeze authorities."
- **0:48–1:00:** "CryptoShield turns those signals into an explainable zero-to-one-hundred score, flagging incomplete data honestly so users never confuse missing telemetry with safety."

### Narração em Português (Revisão / Dublagem)
- **0:00–0:15:** "Tokens de cauda longa na Solana se movem rápido, mas usuários raramente sabem onde termina o dado de mercado e onde começa o estado on-chain. Este é o VKX Solana Markets e Alpha."
- **0:15–0:30:** "Aqui descobrimos pools novos e em tendência na Solana via CoinGecko e GeckoTerminal com controle de rate limit e cache resiliente."
- **0:30–0:48:** "Ao colar qualquer endereço mint da Solana, a VKX consulta o RPC diretamente e separa a proveniência: métricas off-chain da CoinGecko versus autoridades on-chain de SPL e Token-2022."
- **0:48–1:00:** "O CryptoShield transforma esses sinais em uma pontuação explicável de zero a cem, sinalizando dados incompletos com transparência."

---

## 120-Second Script (Extended Walkthrough)
- **0:00–0:20:** Problem statement (long-tail token proliferation, fake valuations, silent API 429 failures turning into zeros).
- **0:20–0:45:** CoinGecko + GeckoTerminal adapter walkthrough (`new_pools`, `trending_pools`, TTL + stale fallback).
- **0:45–1:15:** Direct Solana RPC verification (`SPL Token` vs `Token-2022`, `mintAuthority`, `freezeAuthority`, extensions).
- **1:15–1:45:** Explainable CryptoShield scoring + missing-field detection (`complete | partial | insufficient`).
- **1:45–2:00:** Summary of verified tests (`npm test`, `verify:public`) and VKX Wallet ecosystem integration path.

---

## 180-Second Script (Full Technical Deep Dive)
Adds a 60-second architecture segment (1:45–2:45) explaining:
- Existing VKX Wallet foundation (`marketAlphaService.ts`, `chartDataService.ts`) vs new hackathon module (`EXISTING_WORK.md`).
- Why CoinGecko API data is never conflated with Solana RPC state (`ProvenanceSummary`).
- How `SlidingWindowRateLimiter` and `BoundedTtlCache` prevent 429 blackouts without fabricating synthetic candles or zero prices.

## Recording Checklist
- [ ] Run `npm test` and `npm run verify:public`
- [ ] Start server cleanly and verify `http://127.0.0.1:4171`
- [ ] Run `python scripts/record_demo.py` and inspect `artifacts/video/vkx-solana-markets-demo.webm`
- [ ] Attach `docs/video/subtitles_en.srt` if uploading to YouTube / Loom
