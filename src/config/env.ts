import fs from 'node:fs';
import path from 'node:path';

export type CoinGeckoPlan = 'analyst' | 'pro' | 'demo' | 'public';

export interface ResolvedMarketsEnv {
  apiKey: string;
  plan: CoinGeckoPlan;
  baseUrl: string;
  expiresAtIso?: string;
  isPlanExpired: boolean;
  rpcUrls: string[];
  allowedOrigins: string[];
  demoMode: boolean;
  maxHttpRpm: number;
}

/**
 * Loads `.env.local` and `.env` if present without leaking values or overriding
 * explicit process environment variables.
 */
export function loadLocalEnvFiles(projectRoot: string): void {
  for (const fname of ['.env.local', '.env']) {
    const full = path.join(projectRoot, fname);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

export function maskSecret(value: string): string {
  if (!value) return '(unset)';
  if (value.length <= 8) return '****';
  return `${value.slice(0, 3)}****${value.slice(-3)}`;
}

export function resolveMarketsEnv(projectRoot?: string): ResolvedMarketsEnv {
  if (projectRoot) loadLocalEnvFiles(projectRoot);

  const apiKey = (process.env.COINGECKO_API_KEY || '').trim();
  const rawPlan = (process.env.COINGECKO_API_PLAN || process.env.COINGECKO_API_TIER || '')
    .trim()
    .toLowerCase();

  let plan: CoinGeckoPlan;
  if (rawPlan === 'analyst' || rawPlan === 'pro' || rawPlan === 'demo' || rawPlan === 'public') {
    plan = rawPlan;
  } else {
    plan = apiKey ? 'demo' : 'public';
  }

  const defaultBase =
    plan === 'analyst' || plan === 'pro'
      ? 'https://pro-api.coingecko.com/api/v3'
      : 'https://api.coingecko.com/api/v3';
  const baseUrl = (process.env.COINGECKO_API_BASE_URL || defaultBase).trim().replace(/\/+$/, '');

  const expiresAtIso = (process.env.COINGECKO_API_EXPIRES_AT || '').trim() || undefined;
  let isPlanExpired = false;
  if (expiresAtIso) {
    const parsed = Date.parse(expiresAtIso);
    if (Number.isFinite(parsed) && Date.now() > parsed) {
      isPlanExpired = true;
    }
  }

  const rpcUrls = (process.env.SOLANA_RPC_URLS || 'https://api.mainnet-beta.solana.com')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const demoMode = process.env.VKX_MARKETS_DEMO_MODE === 'true';
  const maxHttpRpm = Math.max(10, Number(process.env.MAX_HTTP_RPM || 120));

  return {
    apiKey,
    plan,
    baseUrl,
    expiresAtIso,
    isPlanExpired,
    rpcUrls,
    allowedOrigins,
    demoMode,
    maxHttpRpm,
  };
}
