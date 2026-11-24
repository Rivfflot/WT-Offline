/**
 * Store service (implementation notes; implementation notes):
 * 1. Native yuplay2 store API on api.gaijinent.com:
 *    - POST /item_info.php (multi-guid and single-guid item pricing in GJN)
 *    - POST /item_purchase.php (pay=gjn purchase from in-game modals)
 *    - POST /redeem_code.php (ActivateAction redeem code)
 * 2. Local web store at /store and /store/api/* for browsing vehicle packs, viewing GJN
 *    balance, purchasing with GJN, and redeeming codes.
 */
import type { Account, AccountStore } from '../accounts/account-store.ts';
import { redactLoginForm } from '../login/form-redaction.ts';
import { userIdFromJwt, userIdFromToken } from '../login/session-credentials.ts';
import { yuplayAnswer } from '../login/yuplay-answer.ts';
import type { PlayerProfiles } from '../profile/player-profiles.ts';
import { balanceOf } from '../profile/profile-currency.ts';
import { remainingPremiumDays } from '../profile/profile-entitlements.ts';
import { serverTimeNow } from '../profile/server-time.ts';
import type { Service, ServiceRequest, ServiceResponse } from '../server/exchange.ts';
import { redeemStoreCode, type RedeemOutcome } from './redeem-codes.ts';
import type { StoreCatalogue, StoreProduct } from './store-catalogue.ts';
import { renderStorePageHtml } from './store-page.ts';
import { buyGjnProduct, canBuyGjnProduct, type GjnPurchaseOutcome } from './store-purchase.ts';

const STORE_API_PATHS = new Set(['/item_info.php', '/item_purchase.php', '/redeem_code.php']);

export class StoreService implements Service {
  readonly name = 'store';
  readonly #accounts: AccountStore;
  readonly #profiles: PlayerProfiles;
  readonly #catalogue: StoreCatalogue;

  constructor(accounts: AccountStore, profiles: PlayerProfiles, catalogue: StoreCatalogue) {
    this.#accounts = accounts;
    this.#profiles = profiles;
    this.#catalogue = catalogue;
  }

  accepts(request: ServiceRequest): boolean {
    if (request.path === '/store' || request.path.startsWith('/store/')) return true;
    if (!STORE_API_PATHS.has(request.path)) return false;
    return request.originalHost === undefined || request.originalHost === 'api.gaijinent.com' || request.originalHost === 'store.gaijin.net';
  }

  handle(request: ServiceRequest): ServiceResponse {
    if (request.path === '/store' || request.path === '/store/') return this.#storePage();
    if (request.path === '/store/api/state' && request.method === 'GET') return this.#webState(request);
    if (request.path === '/store/api/buy' && request.method === 'POST') return this.#webBuy(request);
    if (request.path === '/store/api/redeem' && request.method === 'POST') return this.#webRedeem(request);

    const redacted = redactLoginForm(request.body);
    const apiResponse = request.method !== 'POST'
      ? yuplayAnswer('ERROR', {}, `${request.method} ${request.path} not supported`)
      : request.path === '/item_info.php'
        ? this.#itemInfo(request)
        : request.path === '/item_purchase.php'
          ? this.#itemPurchase(request)
          : this.#redeemCode(request);
    return { ...apiResponse, logNotes: { ...apiResponse.logNotes, redactedRequestBody: redacted, requestText: redacted } };
  }

  #itemInfo(request: ServiceRequest): ServiceResponse {
    const form = new URLSearchParams(request.body.toString('utf8'));
    const guids = [...form.getAll('guids[]'), ...form.getAll('guids'), ...form.getAll('guid')].filter(Boolean);
    const account = this.#accountFromForm(form);
    const profile = account ? this.#profiles.profileOf(account.userId) : undefined;
    const now = serverTimeNow();

    const items: Record<string, unknown> = {};
    let numericId = 1;
    for (const rawGuid of guids) {
      const product = this.#catalogue.byGuid(rawGuid);
      if (!product || product.gjnCost === undefined) continue;
      const canBuy = profile ? canBuyGjnProduct(profile, product, now) : true;
      items[rawGuid] = {
        item_id: numericId++,
        shop_price: product.gjnCost,
        price_usd: product.gjnCost,
        discount_mul: 1.0,
        discount_till: 0,
        title: product.title.en,
        url: '',
        short_desc: product.title.en,
        shop_price_curr: 'gjn',
        multi_purch: product.kind !== 'vehicle-pack',
        can_be_bought: canBuy,
      };
    }
    return yuplayAnswer('OK', { items }, `item_info (${Object.keys(items).length}/${guids.length} items)`);
  }

  #itemPurchase(request: ServiceRequest): ServiceResponse {
    const form = new URLSearchParams(request.body.toString('utf8'));
    const account = this.#accountFromForm(form);
    if (!account) return yuplayAnswer('LOGINERROR', {}, 'item_purchase: unknown token');

    const payMethod = (form.get('pay') ?? 'gjn').toLowerCase();
    if (payMethod !== 'gjn') return yuplayAnswer('BADPAYMENT', {}, `item_purchase: unsupported pay=${payMethod}`);

    const guid = form.get('guid') ?? '';
    const product = this.#catalogue.byGuid(guid);
    if (!product) return yuplayAnswer('NOTFOUND', {}, `item_purchase: unknown guid ${guid}`);

    let outcome: GjnPurchaseOutcome = { ok: false, reason: 'NOT_FOUND' };
    const now = serverTimeNow();
    this.#profiles.updateWhen(account.userId, (saved) => {
      outcome = buyGjnProduct(saved, product, now);
      return outcome.ok;
    });
    if (outcome.ok) return yuplayAnswer('OK', {}, `item_purchase ${product.id} (${product.gjnCost} GJN)`);
    if (outcome.reason === 'NOT_ENOUGH_GJN') return yuplayAnswer('NOMONEY', {}, `item_purchase ${product.id}: insufficient GJN`);
    if (outcome.reason === 'ALREADY_BOUGHT') return yuplayAnswer('ALREADY', {}, `item_purchase ${product.id}: already owned`);
    return yuplayAnswer('NOTFOUND', {}, `item_purchase ${product.id}: not available`);
  }

  #redeemCode(request: ServiceRequest): ServiceResponse {
    const form = new URLSearchParams(request.body.toString('utf8'));
    const account = this.#accountFromForm(form);
    if (!account) return yuplayAnswer('LOGINERROR', {}, 'redeem_code: unknown token');

    const code = form.get('code') ?? '';
    let outcome: RedeemOutcome = { ok: false, reason: 'INVALID_CODE', message: { en: '', zh: '' } };
    const now = serverTimeNow();
    this.#profiles.updateWhen(account.userId, (saved) => {
      outcome = redeemStoreCode(saved, code, now);
      return outcome.ok;
    });
    if (outcome.ok) return yuplayAnswer('OK', {}, `redeem_code ${code} -> OK`);
    return yuplayAnswer(outcome.reason === 'ALREADY_REDEEMED' ? 'ALREADY' : 'NOTFOUND', {}, `redeem_code ${code} -> ${outcome.reason}`);
  }

  #storePage(): ServiceResponse {
    return {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      body: renderStorePageHtml(),
      logNotes: { summary: 'store web page' },
    };
  }

  #webState(request: ServiceRequest): ServiceResponse {
    const requestedId = request.query.get('userId') ?? '';
    const account = (requestedId ? this.#accounts.byUserId(requestedId) : undefined) ?? this.#accounts.activeAccount();
    const now = serverTimeNow();
    const profile = account ? this.#profiles.profileOf(account.userId) : undefined;
    const balance = profile ? balanceOf(profile) : { silverLions: 0, goldenEagles: 0, gjn: 0 };
    const premiumDays = profile ? remainingPremiumDays(profile, now) : 0;

    const products = this.#catalogue.allProducts()
      .filter((product) => product.gjnCost !== undefined)
      .map((product) => toWebProduct(product, profile ? !canBuyGjnProduct(profile, product, now) : false));

    return jsonResponse({
      accounts: this.#accounts.all().map((entry) => ({ userId: entry.userId, login: entry.login, nick: entry.nick })),
      activeUserId: account?.userId ?? '',
      balance,
      premiumDays,
      products,
    }, 'store web state');
  }

  #webBuy(request: ServiceRequest): ServiceResponse {
    const body = parseJsonBody(request.body);
    const userId = typeof body.userId === 'string' ? body.userId : '';
    const productId = typeof body.productId === 'string' ? body.productId : '';
    const account = this.#accounts.byUserId(userId);
    const product = this.#catalogue.byId(productId);
    if (!account || !product || product.gjnCost === undefined) {
      return jsonResponse({ ok: false, message: '未找到账号或商品。' }, 'store web buy: invalid request');
    }

    let outcome: GjnPurchaseOutcome = { ok: false, reason: 'NOT_FOUND' };
    const now = serverTimeNow();
    this.#profiles.updateWhen(account.userId, (saved) => {
      outcome = buyGjnProduct(saved, product, now);
      return outcome.ok;
    });
    if (outcome.ok) {
      return jsonResponse({ ok: true, message: `已购买「${product.title.zh}」（花费 ${product.gjnCost} GJN）。切回游戏窗口即可自动刷新。` }, `store web buy ${product.id}`);
    }
    const msg = outcome.reason === 'NOT_ENOUGH_GJN'
      ? `GJN 余额不足（需要 ${product.gjnCost} GJN，可在兑换码页使用 GJN 充值码或运行 save-cli --gjn）。`
      : outcome.reason === 'ALREADY_BOUGHT'
        ? '已拥有该礼包载具。'
        : '该商品当前不可购买。';
    return jsonResponse({ ok: false, message: msg }, `store web buy ${product.id}: ${outcome.reason}`);
  }

  #webRedeem(request: ServiceRequest): ServiceResponse {
    const body = parseJsonBody(request.body);
    const userId = typeof body.userId === 'string' ? body.userId : '';
    const code = typeof body.code === 'string' ? body.code : '';
    const account = this.#accounts.byUserId(userId);
    if (!account) return jsonResponse({ ok: false, message: '请先在游戏内登录一个本地账号。' }, 'store web redeem: no account');

    let outcome: RedeemOutcome = { ok: false, reason: 'INVALID_CODE', message: { en: '', zh: '无效的兑换码。' } };
    const now = serverTimeNow();
    this.#profiles.updateWhen(account.userId, (saved) => {
      outcome = redeemStoreCode(saved, code, now);
      return outcome.ok;
    });
    return jsonResponse({ ok: outcome.ok, message: outcome.message.zh }, `store web redeem ${code.trim() || '(empty)'}`);
  }

  #accountFromForm(form: URLSearchParams): Account | undefined {
    const userId = userIdFromToken(form.get('token') ?? undefined) ?? userIdFromJwt(form.get('jwt') ?? undefined);
    return (userId ? this.#accounts.byUserId(userId) : undefined) ?? this.#accounts.activeAccount();
  }
}

function toWebProduct(product: StoreProduct, owned: boolean): Record<string, unknown> {
  return {
    id: product.id,
    kind: product.kind,
    titleZh: product.title.zh,
    titleEn: product.title.en,
    gjnCost: product.gjnCost,
    ...(product.goldIncome ? { goldIncome: product.goldIncome } : {}),
    ...(product.premiumDays ? { premiumDays: product.premiumDays } : {}),
    ...(product.vehicle ? { unitName: product.vehicle.name, country: product.vehicle.country, rank: product.vehicle.rank } : {}),
    owned,
  };
}

function parseJsonBody(raw: Buffer): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw.toString('utf8')) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function jsonResponse(payload: unknown, summary: string): ServiceResponse {
  const body = JSON.stringify(payload);
  return {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body,
    logNotes: { summary, responseText: body },
  };
}
