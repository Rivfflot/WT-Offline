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
import { buyMarketplaceCoupon } from './inventory-rules.ts';
import type { InventoryCatalogue } from './itemdef-catalogue.ts';
import type { MarketplaceListing } from './itemdef-types.ts';
import { renderMarketplacePageHtml } from './marketplace-page.ts';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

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

    return {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      body: renderMarketplacePageHtml(),
      logNotes: { summary: `marketplace web page (${request.query.get('n') ?? 'index'})` },
    };
  }

  #state(request: ServiceRequest): ServiceResponse {
    const requestedId = request.query.get('userId') ?? '';
    const account = (requestedId ? this.#accounts.byUserId(requestedId) : undefined) ?? this.#accounts.activeAccount();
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

    return {
      status: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        accounts: this.#accounts.all().map((a) => ({ userId: a.userId, login: a.login, nick: a.nick })),
        currentUserId: account?.userId ?? '',
        balance,
        listings,
      }),
      logNotes: { summary: `marketplace state (${account?.userId ?? 'no-account'})` },
    };
  }

  #buy(request: ServiceRequest): ServiceResponse {
    let payload: { userId?: string; itemdefId?: number; quantity?: number };
    try {
      payload = JSON.parse(request.body.toString('utf8')) as { userId?: string; itemdefId?: number; quantity?: number };
    } catch {
      return jsonMessage(false, '请求格式无效', 'marketplace buy: bad json');
    }

    const account = (payload.userId ? this.#accounts.byUserId(payload.userId) : undefined) ?? this.#accounts.activeAccount();
    if (!account) return jsonMessage(false, '请先在游戏客户端登录一次账号', 'marketplace buy: no account');

    const itemdefId = Number(payload.itemdefId ?? 0);
    const quantity = Math.max(1, Math.min(20, Number(payload.quantity ?? 1)));
    const listing = this.#catalogue.marketplaceListing(itemdefId);
    if (!listing) return jsonMessage(false, '未找到该兑换券商品', `marketplace buy: unknown ${itemdefId}`);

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
      return jsonMessage(false, 'GJN 余额不足（可通过存档修改器或商店兑换码补充 GJN）', `marketplace buy ${itemdefId}: NOMONEY`);
    }
    if (errorReason) {
      return jsonMessage(false, '购买失败', `marketplace buy ${itemdefId}: ${errorReason}`);
    }

    this.#notifyInventoryChanged();
    return jsonMessage(
      true,
      `已购买「${listing.title.zh}」兑换券 x${quantity}！已同步至游戏库存，可在机库【道具 → 库存】中使用兑换。`,
      `marketplace buy ${itemdefId} x${quantity} (${listing.gjnCost * quantity} GJN)`,
    );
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

function jsonMessage(ok: boolean, message: string, summary: string): ServiceResponse {
  return { status: 200, headers: JSON_HEADERS, body: JSON.stringify({ ok, message }), logNotes: { summary } };
}
