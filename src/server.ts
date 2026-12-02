import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SlidingWindowRateLimiter } from './cache/ttlCache.js';
import { resolveMarketsEnv } from './config/env.js';
import { CoinGeckoSolanaClient } from './providers/coingeckoClient.js';
import { isValidSolanaMint, SolanaOnchainInspector } from './providers/solanaOnchain.js';
import { SolanaMarketsService } from './marketsService.js';
import type { MarketCategory } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(__dirname, 'web', 'index.html');

export interface DemoServerOptions {
  port?: number;
  host?: string;
  demoMode?: boolean;
  service?: SolanaMarketsService;
  allowedOrigins?: string[];
  maxHttpRpm?: number;
}

function getClientIp(req: http.IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function applySecurityHeaders(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  allowedOrigins: string[],
  isApi: boolean,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (isApi) {
    res.setHeader('Cache-Control', 'no-store');
  }
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (origin && allowedOrigins.length > 0 && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  }
}

export function createMarketsServer(opts: DemoServerOptions = {}) {
  const env = resolveMarketsEnv(PROJECT_ROOT);
  const demoMode = opts.demoMode ?? env.demoMode;
  const allowedOrigins = opts.allowedOrigins ?? env.allowedOrigins;
  const maxHttpRpm = opts.maxHttpRpm ?? env.maxHttpRpm;
  const ipLimiters = new Map<string, SlidingWindowRateLimiter>();

  const cgClient = new CoinGeckoSolanaClient({
    apiKey: env.apiKey,
    plan: env.plan,
    coingeckoBaseUrl: env.baseUrl,
    expiresAtIso: env.expiresAtIso,
  });

  const service =
    opts.service ??
    new SolanaMarketsService({
      demoMode,
      coingeckoClient: cgClient,
      onchainInspector: new SolanaOnchainInspector({ rpcUrls: env.rpcUrls }),
    });

  const html = fs.readFileSync(HTML_PATH, 'utf8');

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const isApi = url.pathname.startsWith('/api/');
    applySecurityHeaders(req, res, allowedOrigins, isApi);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (isApi) {
      const ip = getClientIp(req);
      let lim = ipLimiters.get(ip);
      if (!lim) {
        lim = new SlidingWindowRateLimiter(maxHttpRpm, 60_000);
        if (ipLimiters.size > 2_000) ipLimiters.clear();
        ipLimiters.set(ip, lim);
      }
      const quota = lim.tryAcquire(Date.now());
      if (!quota.allowed) {
        res.writeHead(429, {
          'Content-Type': 'application/json; charset=utf-8',
          'Retry-After': String(Math.ceil(quota.retryAfterMs / 1000)),
        });
        res.end(JSON.stringify({ ok: false, error: 'Too many requests' }));
        return;
      }
    }

    try {
      if (url.pathname === '/' || url.pathname === '/index.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (url.pathname === '/api/health' || url.pathname === '/api/status') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: true,
            service: 'vkx-solana-markets',
            demoMode,
            telemetry: cgClient.getUsageStats(),
          }),
        );
        return;
      }

      if (url.pathname === '/api/markets') {
        const category = (url.searchParams.get('category') || 'all') as MarketCategory;
        const searchQuery = url.searchParams.get('q') || '';
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const data = await service.discoverTokens({ category, searchQuery, forceRefresh });
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(data));
        return;
      }

      if (url.pathname.startsWith('/api/token/')) {
        const mint = decodeURIComponent(url.pathname.slice('/api/token/'.length));
        if (!isValidSolanaMint(mint)) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'Invalid Solana mint address' }));
          return;
        }
        const token = await service.inspectByMint(mint);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, token }));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Not found' }));
    } catch (err: any) {
      const sanitizedErr = env.apiKey
        ? String(err?.message ?? err).replaceAll(env.apiKey, '[REDACTED]')
        : String(err?.message ?? err);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: sanitizedErr }));
    }
  });

  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const env = resolveMarketsEnv(PROJECT_ROOT);
  const port = Number(process.env.PORT || 4171);
  const host = process.env.HOST || '127.0.0.1';
  const server = createMarketsServer({
    port,
    host,
    demoMode: process.argv.includes('--demo') || env.demoMode,
  });
  server.listen(port, host, () => {
    console.log(
      `VKX Solana Markets listening on http://${host}:${port} (plan=${env.plan}, demoMode=${
        process.argv.includes('--demo') || env.demoMode
      })`,
    );
  });
}
