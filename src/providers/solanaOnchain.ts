import { Connection, PublicKey } from '@solana/web3.js';
import type { OnchainMintMetadata } from '../types.js';

export const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export interface SolanaOnchainConfig {
  rpcUrls?: string[];
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Validates a Solana address strictly by decoding 32-byte PublicKey.
 * Prevents naive base58 regex false positives (pattern from VKX `solana.ts`).
 */
export function isValidSolanaMint(mint: string): boolean {
  const trimmed = String(mint || '').trim();
  if (trimmed.length < 32 || trimmed.length > 44) return false;
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(trimmed)) return false;
  try {
    new PublicKey(trimmed);
    return true;
  } catch {
    return false;
  }
}

export function formatRawSupply(supplyRaw: string, decimals: number): string {
  try {
    const v = BigInt(supplyRaw);
    if (decimals <= 0) return v.toString();
    const s = v.toString().padStart(decimals + 1, '0');
    const intPart = s.slice(0, s.length - decimals);
    const fracPart = s.slice(s.length - decimals).replace(/0+$/, '');
    return fracPart ? `${intPart}.${fracPart}` : intPart;
  } catch {
    return supplyRaw;
  }
}

function isRpcEndpointError(err: unknown): boolean {
  const msg = String((err as any)?.message ?? err ?? '').toLowerCase();
  return (
    /401|403|405|408|429|5\d\d/.test(msg) ||
    msg.includes('fetch') ||
    msg.includes('abort') ||
    msg.includes('timeout') ||
    msg.includes('econn') ||
    msg.includes('rate limit') ||
    msg.includes('unexpected token') ||
    msg.includes('json') ||
    msg.includes('unavailable') ||
    msg.includes('failed to get info')
  );
}

/**
 * Direct Solana RPC mint metadata inspector.
 * Strictly separates on-chain account state from CoinGecko/DEX indexers.
 */
export class SolanaOnchainInspector {
  private readonly rpcUrls: string[];
  private readonly timeoutMs: number;
  private readonly fetchFn?: typeof fetch;

  constructor(cfg: SolanaOnchainConfig = {}) {
    const urls = (cfg.rpcUrls ?? ['https://api.mainnet-beta.solana.com']).filter(Boolean);
    this.rpcUrls = urls.length > 0 ? urls : ['https://api.mainnet-beta.solana.com'];
    this.timeoutMs = cfg.timeoutMs ?? 8_000;
    this.fetchFn = cfg.fetchImpl;
  }

  private createConnection(url: string): Connection {
    const baseFetch = this.fetchFn ?? fetch;
    const timedFetch: typeof fetch = (input, init) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      return baseFetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
    };
    return new Connection(url, { commitment: 'confirmed', fetch: timedFetch as any });
  }

  async inspectMint(mint: string): Promise<OnchainMintMetadata> {
    const now = Date.now();
    const trimmed = String(mint || '').trim();

    if (!isValidSolanaMint(trimmed)) {
      return {
        mint: trimmed,
        validAddress: false,
        existsOnChain: false,
        tokenProgram: 'unknown',
        programId: null,
        decimals: null,
        supplyRaw: null,
        supplyFormatted: null,
        mintAuthority: null,
        freezeAuthority: null,
        isInitialized: null,
        extensions: [],
        rpcEndpointUsed: null,
        fetchedAtMs: now,
        source: 'unavailable',
        error: 'Invalid Solana mint address',
      };
    }

    const pubkey = new PublicKey(trimmed);
    let lastError = 'All Solana RPC endpoints failed';

    for (const rpcUrl of this.rpcUrls) {
      try {
        const connection = this.createConnection(rpcUrl);
        const parsedInfo = await connection.getParsedAccountInfo(pubkey, 'confirmed');
        const value = parsedInfo.value;

        if (!value) {
          return {
            mint: trimmed,
            validAddress: true,
            existsOnChain: false,
            tokenProgram: 'unknown',
            programId: null,
            decimals: null,
            supplyRaw: null,
            supplyFormatted: null,
            mintAuthority: null,
            freezeAuthority: null,
            isInitialized: null,
            extensions: [],
            rpcEndpointUsed: rpcUrl,
            fetchedAtMs: Date.now(),
            source: 'solana_rpc',
            error: 'Mint account not found on chain',
          };
        }

        const owner = value.owner.toBase58();
        const tokenProgram =
          owner === SPL_TOKEN_PROGRAM_ID
            ? 'spl-token'
            : owner === TOKEN_2022_PROGRAM_ID
            ? 'token-2022'
            : 'unknown';

        const parsed: any = (value.data as any)?.parsed;
        const info = parsed?.info ?? {};
        const decimals = typeof info.decimals === 'number' ? info.decimals : null;
        const supplyRaw = info.supply !== undefined ? String(info.supply) : null;
        const extensions = Array.isArray(info.extensions)
          ? info.extensions.map((ext: any) => String(ext?.extension || 'unknown'))
          : [];

        return {
          mint: trimmed,
          validAddress: true,
          existsOnChain: true,
          tokenProgram,
          programId: owner,
          decimals,
          supplyRaw,
          supplyFormatted:
            supplyRaw !== null && decimals !== null ? formatRawSupply(supplyRaw, decimals) : null,
          mintAuthority: info.mintAuthority ? String(info.mintAuthority) : null,
          freezeAuthority: info.freezeAuthority ? String(info.freezeAuthority) : null,
          isInitialized: typeof info.isInitialized === 'boolean' ? info.isInitialized : null,
          extensions,
          rpcEndpointUsed: rpcUrl,
          fetchedAtMs: Date.now(),
          source: 'solana_rpc',
        };
      } catch (err: any) {
        lastError = String(err?.message ?? err);
        if (!isRpcEndpointError(err)) break;
      }
    }

    return {
      mint: trimmed,
      validAddress: true,
      existsOnChain: false,
      tokenProgram: 'unknown',
      programId: null,
      decimals: null,
      supplyRaw: null,
      supplyFormatted: null,
      mintAuthority: null,
      freezeAuthority: null,
      isInitialized: null,
      extensions: [],
      rpcEndpointUsed: null,
      fetchedAtMs: Date.now(),
      source: 'unavailable',
      error: lastError,
    };
  }
}
