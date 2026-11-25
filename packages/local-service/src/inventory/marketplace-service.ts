/**
 * Local GJN Marketplace web service (`/trade.gaijin.net` and `trade.gaijin.net` host;
 * implementation notes). Lets players browse and buy all 466 stock marketplace coupons
 * (vehicles, skins, decals, attachables, pilot/unlocks) with GJN, depositing coupons into
 * `extInventory` and pushing `mrpc.generic_notify` (`inventory.changed`) to active game clients.
 */
import type { BlkBlock } from '@wto/blk';
import type { AccountStore } from '../accounts/account-store.ts';
import type { PlayerProfiles } from '../profile/player-profiles.ts';
import { balanceOf } from '../profile/profile-currency.ts';
import { externalInventoryItems } from '../profile/profile-external-inventory.ts';
import { ownsVehicle } from '../profile/profile-hangar.ts';
import { ownsResource } from '../profile/profile-resources.ts';
import { earnedUnlocks } from '../profile/profile-unlocks.ts';
import type { Service, ServiceRequest, ServiceResponse } from '../server/exchange.ts';
import {
  createStaticWebSite,
  jsonResponse,
  parseJsonBody,
  requireWebActionAccount,
  selectWebViewAccount,
} from '../web-ui/web-helpers.ts';
import { buyMarketplaceCoupon } from './inventory-rules.ts';
import type { InventoryCatalogue } from './itemdef-catalogue.ts';
import type { MarketplaceListing } from './itemdef-types.ts';

const MARKET_WEB = createStaticWebSite(new URL('./web/', import.meta.url));

export class MarketplaceService implements Service {
  readonly name = 'marketplace';
  readonly #accounts: AccountStore;
  readonly #profiles: PlayerProfiles;
  readonly #catalogue: InventoryCatalogue;
  readonly #notifyInventoryChanged: () => void;

  constructor(
    accounts: AccountStore,
    profiles: PlayerProfiles,
    catalogue: InventoryCatalogue,
    notifyInventoryChanged: () => void,
  ) {
    this.#accounts = accounts;
    this.#profiles = profiles;
    this.#catalogue = catalogue;
    this.#notifyInventoryChanged = notifyInventoryChanged;
  }

  accepts(request: ServiceRequest): boolean {
    return request.originalHost === 'trade.gaijin.net'
      || request.path === '/trade.gaijin.net'
      || request.path.startsWith('/trade.gaijin.net/');
  }

  handle(request: ServiceRequest): ServiceResponse {
    const subPath = request.path.startsWith('/trade.gaijin.net')
      ? (request.path.slice('/trade.gaijin.net'.length) || '/')
      : request.path;

    if (subPath === '/api/state' && request.method === 'GET') return this.#state(request);
    if (subPath === '/api/buy' && request.method === 'POST') return this.#buy(request);

    return MARKET_WEB.serve(subPath, `marketplace web (${request.query.get('n') ?? 'index'})`)
      ?? { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: 'Not found', logNotes: { summary: `marketplace 404: ${subPath}` } };
  }

  #state(request: ServiceRequest): ServiceResponse {
    const account = selectWebViewAccount(this.#accounts, request.query.get('userId'));
    const profile = account ? this.#profiles.profileOf(account.userId) : undefined;
    const balance = profile ? balanceOf(profile) : { silverLions: 0, goldenEagles: 0, gjn: 0 };

    const heldCounts = new Map<number, number>();
    if (profile) {
      for (const item of externalInventoryItems(profile)) {
        heldCounts.set(item.itemDefId, (heldCounts.get(item.itemDefId) ?? 0) + item.quantity);
      }
    }
    const unlockedSet = profile ? earnedUnlocks(profile) : new Set<string>();

    const listings = this.#catalogue.marketplaceListings().map((listing) => ({
      ...listing,
      couponCount: heldCounts.get(listing.itemdefId) ?? 0,
      alreadyActivated: profile ? isListingAlreadyActivated(profile, listing, unlockedSet) : false,
    }));

    return jsonResponse({
      accounts: this.#accounts.all().map((a) => ({ userId: a.userId, login: a.login, nick: a.nick })),
      currentUserId: account?.userId ?? '',
      balance,
      listings,
    }, `marketplace state (${account?.userId ?? 'no-account'})`);
  }

  #buy(request: ServiceRequest): ServiceResponse {
    const body = parseJsonBody(request.body);
    const account = requireWebActionAccount(this.#accounts, body.userId);
    if (!account) {
      return jsonResponse({ ok: false, message: '未找到指定账号，请先在游戏客户端登录并在页面右上角选择账号。' }, 'marketplace buy: unknown account');
    }

    const itemdefId = Number(body.itemdefId ?? 0);
    const rawQuantity = body.quantity === undefined ? 1 : Number(body.quantity);
    if (!Number.isSafeInteger(itemdefId) || itemdefId <= 0 || !Number.isSafeInteger(rawQuantity) || rawQuantity < 1 || rawQuantity > 20) {
      return jsonResponse({ ok: false, message: '请求参数无效（每次购买数量需为 1～20 的整数）。' }, 'marketplace buy: bad params');
    }
    const quantity = rawQuantity;
    const listing = this.#catalogue.marketplaceListing(itemdefId);
    if (!listing) return jsonResponse({ ok: false, message: '未找到该兑换券商品。' }, `marketplace buy: unknown ${itemdefId}`);

    let errorReason: 'NOT_FOUND' | 'NOT_ENOUGH_GJN' | undefined;
    this.#profiles.updateWhen(account.userId, (saved) => {
      const res = buyMarketplaceCoupon(saved, this.#catalogue, itemdefId, quantity);
      if (!res.ok) {
        errorReason = res.reason;
        return false;
      }
      return true;
    });

    if (errorReason === 'NOT_ENOUGH_GJN') {
      return jsonResponse({ ok: false, message: 'GJN 余额不足（可通过存档修改器或商店兑换码补充 GJN）。' }, `marketplace buy ${itemdefId}: NOMONEY`);
    }
    if (errorReason) {
      return jsonResponse({ ok: false, message: '购买失败。' }, `marketplace buy ${itemdefId}: ${errorReason}`);
    }

    this.#notifyInventoryChanged();
    return jsonResponse({
      ok: true,
      message: `已购买「${listing.title.zh}」兑换券 x${quantity}！已同步至游戏库存，可在机库【道具 → 库存】中使用兑换。`,
    }, `marketplace buy ${itemdefId} x${quantity} (${listing.gjnCost * quantity} GJN)`);
  }
}

function isListingAlreadyActivated(profile: BlkBlock, listing: MarketplaceListing, unlockedSet: ReadonlySet<string>): boolean {
  switch (listing.category) {
    case 'vehicle':
      return ownsVehicle(profile, listing.targetKey);
    case 'skin':
    case 'decal':
    case 'attachable':
      return ownsResource(profile, listing.targetKey);
    case 'unlock':
      return unlockedSet.has(listing.targetKey);
  }
}
