import { SolanaMarketsService } from '../src/index.js';

async function main() {
  const service = new SolanaMarketsService({ demoMode: true });
  const res = await service.discoverTokens({ category: 'all' });
  console.log('Status:', res.status, 'Demo fixture:', res.isDemoFixture);
  for (const item of res.items) {
    console.log(
      `${item.symbol} (${item.mint}) | price=$${item.priceUsd} | risk=${item.security.riskLevel}(${item.security.riskScore}) | marketSrc=${item.provenance.marketDataSource} | rpcSrc=${item.provenance.onchainDataSource}`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
