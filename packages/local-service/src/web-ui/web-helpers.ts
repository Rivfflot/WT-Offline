/**
 * Shared static-asset server, JSON helpers, and explicit account resolution for local web UIs
 * (`/store` and `/trade.gaijin.net`; implementation notes).
 */
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Account, AccountStore } from '../accounts/account-store.ts';
import type { ServiceResponse } from '../server/exchange.ts';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

const ALLOWED_ASSETS = new Set(['index.html', 'styles.css', 'app.js']);

export interface StaticWebSite {
  serve(subPath: string, summaryPrefix: string): ServiceResponse | undefined;
}

export function createStaticWebSite(folderUrl: URL): StaticWebSite {
  const rootDir = fileURLToPath(folderUrl);
  return {
    serve(subPath: string, summaryPrefix: string): ServiceResponse | undefined {
      const normalized = subPath === '' || subPath === '/' ? 'index.html' : subPath.replace(/^\/+/, '');
      if (!ALLOWED_ASSETS.has(normalized)) return undefined;
      const contentType = CONTENT_TYPES[extname(normalized)] ?? 'application/octet-stream';
      const body = readFileSync(join(rootDir, normalized));
      return {
        status: 200,
        headers: { 'content-type': contentType, 'cache-control': 'no-cache' },
        body,
        logNotes: { summary: `${summaryPrefix}: ${normalized}` },
      };
    },
  };
}

export function parseJsonBody(raw: Buffer): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw.toString('utf8')) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function jsonResponse(payload: unknown, summary: string): ServiceResponse {
  const body = JSON.stringify(payload);
  return {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body,
    logNotes: { summary, responseText: body.slice(0, 1200) },
  };
}

/**
 * Select the account displayed in a read-only web state query:
 * - when `requestedUserId` is provided, look up that exact account (never falling back to another);
 * - when `requestedUserId` is omitted on initial page load, default the UI selector to the first registered account.
 */
export function selectWebViewAccount(accounts: AccountStore, requestedUserId: string | null): Account | undefined {
  const trimmed = requestedUserId?.trim() ?? '';
  return trimmed ? accounts.byUserId(trimmed) : accounts.all()[0];
}

/**
 * Require an explicit, valid `userId` on mutating web actions (buy, redeem); never fall back.
 */
export function requireWebActionAccount(accounts: AccountStore, rawUserId: unknown): Account | undefined {
  if (typeof rawUserId !== 'string') return undefined;
  const trimmed = rawUserId.trim();
  return trimmed ? accounts.byUserId(trimmed) : undefined;
}
