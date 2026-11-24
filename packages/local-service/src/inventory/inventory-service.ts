/**
 * External inventory HTTP service (`inventory-proxy-0{1,2}.gaijin.net/char`; implementation notes).
 *
 * Unlike CharService (which prepends the `0x69` uncompressed marker to binary BLK answers),
 * `charsq` (`0x459cac0 -> 0x459e020`) parses the raw HTTP body directly as UTF-8 JSON unless
 * it equals `"!OK"` or starts with `"!ERROR:"`.
 */
import type { Account, AccountStore } from '../accounts/account-store.ts';
import { userIdFromToken } from '../login/session-credentials.ts';
import type { PlayerProfiles } from '../profile/player-profiles.ts';
import type { Service, ServiceRequest, ServiceResponse } from '../server/exchange.ts';
import { exchangeInventoryItems, toInventoryJsonList, type ExchangeMaterialInput } from './inventory-rules.ts';
import type { InventoryCatalogue } from './itemdef-catalogue.ts';

const INVENTORY_HOST = /^inventory-proxy-[a-z0-9-]+\.gaijin\.net$/;
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const TEXT_HEADERS = { 'content-type': 'text/plain; charset=utf-8' };

export class InventoryService implements Service {
  readonly name = 'inventory';
  readonly #accounts: AccountStore;
  readonly #profiles: PlayerProfiles;
  readonly #catalogue: InventoryCatalogue;

  constructor(accounts: AccountStore, profiles: PlayerProfiles, catalogue: InventoryCatalogue) {
    this.#accounts = accounts;
    this.#profiles = profiles;
    this.#catalogue = catalogue;
  }

  accepts(request: ServiceRequest): boolean {
    return request.originalHost !== undefined && INVENTORY_HOST.test(request.originalHost);
  }

  handle(request: ServiceRequest): ServiceResponse {
    const action = headerOf(request, 'action') ?? '';
    switch (action) {
      case 'GetInventory':
        return this.#getInventory(request);
      case 'GetItemDefsClient':
        return this.#getItemDefs(request);
      case 'GetItemPrices':
        return this.#getItemPrices(request);
      case 'GetItemDefChances':
        return this.#getItemDefChances(request);
      case 'ExchangeItems':
        return this.#exchangeItems(request);
      case 'CancelDelayedExchange':
        return jsonResponse({ response: { item_json: [] } }, 'CancelDelayedExchange -> 0 items');
      default:
        return jsonResponse({ response: {} }, `${action || '(no action)'} -> empty response`);
    }
  }

  #getInventory(request: ServiceRequest): ServiceResponse {
    const account = this.#resolveAccount(request);
    if (!account) return errorResponse('UNAUTHORIZED', 'GetInventory: unknown account');
    const items = toInventoryJsonList(this.#profiles.profileOf(account.userId), account.userId);
    return jsonResponse({ response: { item_json: items } }, `GetInventory -> ${items.length} stack(s)`);
  }

  #getItemDefs(request: ServiceRequest): ServiceResponse {
    const rawIds = headerOf(request, 'itemdefids') ?? '';
    const language = headerOf(request, 'language') ?? 'english';
    const ids = rawIds.split(',').map((part) => Number(part.trim())).filter((n) => Number.isSafeInteger(n) && n > 0);
    const defs = this.#catalogue.itemDefs(ids, language);
    return jsonResponse({ response: { itemdef_json: defs } }, `GetItemDefsClient (${defs.length} defs, lang=${language})`);
  }

  #getItemPrices(request: ServiceRequest): ServiceResponse {
    const currency = headerOf(request, 'currency') === 'WTE' ? 'WTE' : 'WTS';
    const itemPrices = this.#catalogue.pricesForCurrency(currency);
    return jsonResponse({ response: { itemPrices } }, `GetItemPrices (${currency}) -> ${itemPrices.length} item(s)`);
  }

  #getItemDefChances(request: ServiceRequest): ServiceResponse {
    const rawId = headerOf(request, 'itemdefs') ?? '';
    const generatorId = Number(rawId.trim());
    const chances = Number.isSafeInteger(generatorId) ? this.#catalogue.chancesForGenerator(generatorId) : undefined;
    const response: Record<string, unknown> = chances ? { [String(generatorId)]: chances } : {};
    return jsonResponse({ response }, `GetItemDefChances (${generatorId}) -> ${chances?.length ?? 0} drop(s)`);
  }

  #exchangeItems(request: ServiceRequest): ServiceResponse {
    const account = this.#resolveAccount(request);
    if (!account) return errorResponse('UNAUTHORIZED', 'ExchangeItems: unknown account');

    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(request.body.toString('utf8')) as Record<string, unknown>;
      parsed = typeof raw.data === 'object' && raw.data !== null ? raw.data as Record<string, unknown> : raw;
    } catch {
      return errorResponse('BAD_JSON', 'ExchangeItems: invalid JSON');
    }

    const outputItemDefId = Number(parsed.outputitemdefid ?? 0);
    const quantity = Number(parsed.quantity ?? 1);
    const rawMaterials = Array.isArray(parsed.materials) ? parsed.materials : [];
    const materials: ExchangeMaterialInput[] = rawMaterials.flatMap((m) => {
      if (typeof m !== 'object' || m === null) return [];
      const rec = m as Record<string, unknown>;
      return [{
        itemid: String(rec.itemid ?? ''),
        itemdefid: Number(rec.itemdefid ?? 0),
        quantity: Number(rec.quantity ?? 0),
      }];
    });

    let delta: unknown[] | undefined;
    let errorCode = 'EXCHANGE_FAILED';
    this.#profiles.updateWhen(account.userId, (saved) => {
      const res = exchangeInventoryItems(saved, account.userId, this.#catalogue, outputItemDefId, quantity, materials);
      if (!res.ok) {
        errorCode = res.code;
        return false;
      }
      delta = res.delta;
      return true;
    });

    if (!delta) return errorResponse(errorCode, `ExchangeItems (${outputItemDefId}) -> ${errorCode}`);
    return jsonResponse({ response: { item_json: delta } }, `ExchangeItems (${outputItemDefId} x${quantity}) -> ${delta.length} delta item(s)`);
  }

  #resolveAccount(request: ServiceRequest): Account | undefined {
    const uidHint = headerOf(request, 'uidhint');
    if (uidHint) {
      const found = this.#accounts.byUserId(uidHint);
      if (found) return found;
    }
    const token = headerOf(request, 'token');
    const tokenUid = token ? userIdFromToken(token) : undefined;
    if (tokenUid) {
      const found = this.#accounts.byUserId(tokenUid);
      if (found) return found;
    }
    return this.#accounts.activeAccount();
  }
}

function headerOf(request: ServiceRequest, name: string): string | undefined {
  const value = request.headers[name];
  const text = Array.isArray(value) ? value[0] : value;
  return text ? text : undefined;
}

function jsonResponse(payload: unknown, summary: string): ServiceResponse {
  const body = JSON.stringify(payload);
  return { status: 200, headers: JSON_HEADERS, body, logNotes: { summary, responseText: body.slice(0, 1200) } };
}

function errorResponse(code: string, summary: string): ServiceResponse {
  return { status: 200, headers: TEXT_HEADERS, body: `!ERROR:${code}`, logNotes: { summary } };
}
