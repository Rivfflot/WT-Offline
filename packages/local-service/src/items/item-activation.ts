/**
 * Activating classic items. Each request names the item by uid.
 *
 * cln_set_current_booster   name:t      (scripts items/itemsClasses/itemBooster.nut)
 *   Any number of boosters can be active (the scripts only warn that stacking lowers their
 *   effect). What they do in battle belongs to the battle phase.
 * cln_set_current_personal_discount   name:t   (itemDiscount.nut)
 *   The item's lifetime after activation (expiredTimeHAfterActivation) starts now. The
 *   discount itself applies to purchases (items/personal-discounts.ts).
 * cln_set_current_wager   name:t wager:i   (itemWager.nut)
 *   The stake is paid now, in golden eagles for goldWager contracts and in silver lions
 *   otherwise; it must be minWager, or (when maxWager is set) a minWager + k x wagerStep
 *   up to maxWager, as the scripts' stake slider offers. Only one contract runs: starting
 *   another replaces it, and the replaced one is gone (the scripts ask the player first,
 *   msgbox/conflictingWager). Counting wins and paying out belongs to the battle phase.
 */
import { setParam, type BlkBlock } from '@wto/blk';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { activate, activeUids, itemRecord, ownedItem, removeItem, setItemExpiry } from '../profile/profile-items.ts';
import { hoursToTicks, type ServerTime } from '../profile/server-time.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { ItemCatalogue } from './item-catalogue.ts';

export function activateBooster(profile: BlkBlock, uid: string): RuleOutcome {
  const owned = ownedItem(profile, uid);
  if (!owned || owned.type !== 'rateBooster' || owned.count < 1) return refused('BAD_PARAMS');
  if (activeUids(profile, 'itemActiveBoosters').includes(uid)) return refused('NOT_AVAILABLE');
  activate(profile, 'itemActiveBoosters', uid);
  return ACCEPTED;
}

export function activateDiscount(profile: BlkBlock, catalogue: ItemCatalogue, uid: string, now: ServerTime): RuleOutcome {
  const owned = ownedItem(profile, uid);
  const item = owned && catalogue.item(owned.id);
  if (!owned || !item || owned.type !== 'personalDiscounts') return refused('BAD_PARAMS');
  if (activeUids(profile, 'itemActiveDiscounts').includes(uid)) return refused('NOT_AVAILABLE');
  if (item.lifetimeHoursAfterActivation !== undefined) {
    const end = now + hoursToTicks(item.lifetimeHoursAfterActivation);
    if (owned.expiresAt === undefined || end < owned.expiresAt) setItemExpiry(profile, uid, end);
  }
  activate(profile, 'itemActiveDiscounts', uid);
  return ACCEPTED;
}

export function startWager(profile: BlkBlock, catalogue: ItemCatalogue, uid: string, stake: number): RuleOutcome {
  const owned = ownedItem(profile, uid);
  const limits = owned && catalogue.item(owned.id)?.wager;
  const record = itemRecord(profile, uid);
  if (!owned || !limits || !record || owned.type !== 'wager') return refused('BAD_PARAMS');
  const current = activeUids(profile, 'itemActiveWagers');
  if (current.includes(uid)) return refused('NOT_AVAILABLE');
  if (!isOfferedStake(stake, limits.minStake, limits.maxStake, limits.stakeStep)) return refused('BAD_PARAMS');
  const price: Price = limits.goldenEagles ? { silverLions: 0, goldenEagles: stake } : { silverLions: stake, goldenEagles: 0 };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  for (const replaced of current) removeItem(profile, replaced);
  setParam(record, 'wager', { type: 'int', value: stake });
  setParam(record, 'numWins', { type: 'int', value: 0 });
  setParam(record, 'numBattles', { type: 'int', value: 0 });
  activate(profile, 'itemActiveWagers', uid);
  return ACCEPTED;
}

function isOfferedStake(stake: number, min: number, max: number, step: number): boolean {
  if (max === 0 || max === min) return stake === min;
  return stake >= min && stake <= max && ((stake - min) % step === 0 || stake === max);
}
