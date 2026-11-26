/**
 * The JSON requests of the local store page (/store, shown in the game's built-in browser;
 * implementation notes):
 *   GET  /store/api/state?userId=   balances, products and redeem code help for one account
 *   POST /store/api/buy             { userId, productId }
 *   POST /store/api/redeem          { userId, code }
 * Texts for the player come in both page languages ({ en, zh }); the page picks one.
 */
import type { AccountStore } from '../accounts/account-store.ts';
import type { LocalizedText } from '../game-data/datasets/unit-names.ts';
import type { PlayerProfiles } from '../profile/player-profiles.ts';
import { balanceOf } from '../profile/profile-currency.ts';
import { remainingPremiumDays } from '../profile/profile-entitlements.ts';
import { serverTimeNow } from '../profile/server-time.ts';
import type { ServiceRequest, ServiceResponse } from '../server/exchange.ts';
import { jsonResponse, parseJsonBody, requireWebActionAccount, selectWebViewAccount } from '../web-ui/web-helpers.ts';
import { describeRedeemCodes, gjnText, redeemStoreCode, type RedeemOutcome } from './redeem-codes.ts';
import type { RedeemTuning } from './redeem-tuning.ts';
import type { StoreCatalogue, StoreProduct } from './store-catalogue.ts';
import { buyFreeStoreProduct, buyGjnProduct, canBuyGjnProduct, type GjnPurchaseOutcome } from './store-purchase.ts';

const NO_ACCOUNT: LocalizedText = { zh: '没有找到这个账号，请先在右上角选择账号。', en: 'Account not found. Pick an account at the top right first.' };

export class StoreWebApi {
  readonly #accounts: AccountStore;
  readonly #profiles: PlayerProfiles;
  readonly #catalogue: StoreCatalogue;
  readonly #redeemCodes: RedeemTuning;

  constructor(accounts: AccountStore, profiles: PlayerProfiles, catalogue: StoreCatalogue, redeemCodes: RedeemTuning) {
    this.#accounts = accounts;
    this.#profiles = profiles;
    this.#catalogue = catalogue;
    this.#redeemCodes = redeemCodes;
  }

  /** The answer for /store/api/<name>, or undefined when it is not an API request. */
  handle(apiPath: string, request: ServiceRequest): ServiceResponse | undefined {
    if (apiPath === '/api/state' && request.method === 'GET') return this.#state(request);
    if (apiPath === '/api/buy' && request.method === 'POST') return this.#buy(request);
    if (apiPath === '/api/redeem' && request.method === 'POST') return this.#redeem(request);
    return undefined;
  }

  #state(request: ServiceRequest): ServiceResponse {
    const account = selectWebViewAccount(this.#accounts, request.query.get('userId'));
    const now = serverTimeNow();
    const profile = account ? this.#profiles.profileOf(account.userId) : undefined;
    const products = this.#catalogue.allProducts()
      .filter((product) => product.gjnCostCents !== undefined)
      .map((product) => webProduct(product, profile ? !canBuyGjnProduct(profile, product, now) : false));
    return jsonResponse({
      accounts: this.#accounts.all().map((entry) => ({ userId: entry.userId, login: entry.login, nick: entry.nick })),
      activeUserId: account?.userId ?? '',
      balance: profile ? balanceOf(profile) : { silverLions: 0, goldenEagles: 0, gjnCents: 0 },
      premiumDays: profile ? remainingPremiumDays(profile, now) : 0,
      products,
      redeemHelp: describeRedeemCodes(this.#redeemCodes),
    }, `store web state (${account?.userId ?? 'no account'})`);
  }

  #buy(request: ServiceRequest): ServiceResponse {
    const body = parseJsonBody(request.body);
    const account = requireWebActionAccount(this.#accounts, body.userId);
    const product = typeof body.productId === 'string' ? this.#catalogue.byId(body.productId) : undefined;
    if (!account) return jsonResponse({ ok: false, message: NO_ACCOUNT }, 'store web buy: unknown account');
    if (!product || product.gjnCostCents === undefined) {
      return jsonResponse({ ok: false, message: { zh: '没有找到这个商品。', en: 'Product not found.' } }, 'store web buy: unknown product');
    }
    if (body.payMethod !== undefined && body.payMethod !== 'gjn' && body.payMethod !== 'free') {
      return jsonResponse({ ok: false, message: { zh: '不支持这种支付方式。', en: 'Unsupported payment method.' } }, 'store web buy: bad payMethod');
    }
    const isFree = body.payMethod === 'free';

    let outcome: GjnPurchaseOutcome = { ok: false, reason: 'NOT_FOUND' };
    const now = serverTimeNow();
    this.#profiles.updateWhen(account.userId, (saved) => {
      outcome = isFree ? buyFreeStoreProduct(saved, product, now) : buyGjnProduct(saved, product, now);
      return outcome.ok;
    });
    const modeTag = isFree ? 'free' : 'gjn';
    return jsonResponse({ ok: outcome.ok, message: purchaseMessage(outcome, product, isFree) }, `store web buy ${product.id} (${modeTag}): ${outcome.ok ? 'OK' : outcome.reason}`);
  }

  #redeem(request: ServiceRequest): ServiceResponse {
    const body = parseJsonBody(request.body);
    const account = requireWebActionAccount(this.#accounts, body.userId);
    if (!account) return jsonResponse({ ok: false, message: NO_ACCOUNT }, 'store web redeem: unknown account');
    const code = typeof body.code === 'string' ? body.code : '';
    let outcome: RedeemOutcome | undefined;
    const now = serverTimeNow();
    this.#profiles.updateWhen(account.userId, (saved) => {
      outcome = redeemStoreCode(saved, code, now, this.#redeemCodes);
      return outcome.ok;
    });
    return jsonResponse({ ok: outcome?.ok ?? false, message: outcome?.message }, `store web redeem ${code.trim() || '(empty)'}`);
  }
}

function purchaseMessage(outcome: GjnPurchaseOutcome, product: StoreProduct, isFree: boolean): LocalizedText {
  const cost = gjnText(product.gjnCostCents ?? 0);
  if (outcome.ok) {
    return isFree
      ? {
          zh: `老福爷付过了！已直接获得「${product.title.zh}」。关闭商店窗口后机库会自动刷新。`,
          en: `Paid by 老福爷! Claimed "${product.title.en}". Close the store window to refresh the hangar.`,
        }
      : {
          zh: `已购买「${product.title.zh}」，花费 ${cost} GJN。关闭商店窗口后机库会自动刷新。`,
          en: `Bought "${product.title.en}" for ${cost} GJN. Close the store window to refresh the hangar.`,
        };
  }
  if (outcome.reason === 'NOT_ENOUGH_GJN') {
    return { zh: `GJN 不够：需要 ${cost} GJN。可直接点「老福爷付过了」，或在"兑换码"页用 GJN 充值码补充。`, en: `Not enough GJN: ${cost} GJN needed. Use "老福爷付过了" or a GJN code on the Redeem tab.` };
  }
  if (outcome.reason === 'ALREADY_BOUGHT') return { zh: '你已经拥有该礼包内的载具。', en: 'You already own the vehicle(s) in this pack.' };
  return { zh: '这个商品现在买不了。', en: 'This product cannot be bought right now.' };
}

function webProduct(product: StoreProduct, owned: boolean): Record<string, unknown> {
  const vehicles = product.vehicles;
  const firstVehicle = vehicles?.[0];
  const ranks = vehicles ? [...new Set(vehicles.map((vehicle) => vehicle.rank))].sort((a, b) => a - b) : undefined;
  return {
    id: product.id,
    ...(product.guid ? { guid: product.guid } : {}),
    ...(product.artworkGroup ? { artworkGroup: product.artworkGroup } : {}),
    kind: product.kind,
    title: product.title,
    gjnCostCents: product.gjnCostCents,
    ...(product.goldIncome ? { goldIncome: product.goldIncome } : {}),
    ...(product.silverIncome ? { silverIncome: product.silverIncome } : {}),
    ...(product.premiumDays ? { premiumDays: product.premiumDays } : {}),
    ...(firstVehicle && vehicles ? {
      unitName: firstVehicle.name,
      country: firstVehicle.country,
      rank: ranks![ranks!.length - 1]!,
      ranks,
      vehicles: vehicles.map((vehicle, index) => ({
        unitName: vehicle.name,
        rank: vehicle.rank,
        title: product.vehicleTitles?.[index] ?? { en: vehicle.name, zh: vehicle.name },
      })),
    } : {}),
    owned,
  };
}
