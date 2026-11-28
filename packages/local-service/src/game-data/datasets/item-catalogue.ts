/**
 * Dataset: the classic items, char.vromfs.bin config/items.blk.
 * One block per item, named after the item:
 *
 *   <item>{
 *     type:t                       rateBooster, personalDiscounts, wager, missionOrder, universalSpare
 *     cost:i costGold:i            price of one piece; most items have none (prizes only)
 *     sell_count_step:i            pieces per purchase
 *     purchase_feature:t           sold only to players with that feature ("devItemShop")
 *     expiredTimeH:r               lifetime in hours from when the player gets it
 *     expiredTimeHAfterActivation:r   lifetime in hours from activation
 *     expiredAt:t                  absolute end, "YYYY-MM-DD hh:mm:ss" UTC
 *     canPacked:b                  the pieces stack under one uid
 *     universalSpareParams{ numSpares:i country:t... unitType:t... minRank:i maxRank:i }
 *     rateBoosterParams{ wpRate:i xpRate:i       percent added to the battle's Silver Lions / Research Points
 *       personal:b                               no: "(all allies)" booster; missing = personal
 *       spentInSessionTimeMin:i                  each such span of one battle counts as one more battle
 *       event{ type:t condition{...} }           only rewards of this event (kill, kill_ground, assist)
 *       stop{ type:t num:i }                     ends after num sessionsStarted / killedPlayers / killedGround
 *     }
 *     wagerParams{ minWager:i maxWager:i wagerStep:i goldWager:b maxWins:i maxFails:i
 *       win{ <unlock mode> }                     what one battle must achieve to complete a stage
 *       active{ <unlock mode> condition{...} }   which battles count at all
 *       winParams{ reward{ param:i <type>RewardParams:p3 } ... }   wpRewardParams, goldRewardParams,
 *                                                rpRewardParams, freeRpRewardParams: (a, b, c)
 *     }
 *     personalDiscountsParams{ purchasesMaxCount:i discountsDesc{ <category>{ <key>:i aircrafts{ <vehicle>:i } } } }
 *   }
 */
import { findParam, type BlkBlock } from '@wto/blk';
import { unlockModeOf, type StreakMode } from './battle-streaks.ts';
import { blockAt, boolField, numberField, stringField, stringList } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const ITEMS = 'config/items.blk';

export interface SpareConditions {
  readonly spares: number;
  /** Empty: any country. */
  readonly countries: readonly string[];
  /** The client's lower-case unit type names (aircraft, tank, ship, helicopter, boat); empty: any. */
  readonly unitTypes: readonly string[];
  readonly minRank?: number;
  readonly maxRank?: number;
}

export interface BoosterDefinition {
  readonly wpPercent: number;
  readonly rpPercent: number;
  /** False for the "(all allies)" boosters. */
  readonly personal: boolean;
  /** spentInSessionTimeMin; 0 when a battle counts once however long it lasts. */
  readonly minutesPerBattle: number;
  /** rateBoosterParams/event: the booster only adds to the rewards of this event. */
  readonly event?: StreakMode;
  readonly stop: { readonly type: string; readonly count: number };
}

export type WagerRewardKind = 'rp' | 'freeRp' | 'wp' | 'gold';
export type WagerRewardTerms = readonly [a: number, b: number, c: number];

export interface WagerReward {
  /** The stage (number of won battles) from which this reward applies. */
  readonly stage: number;
  readonly terms: Readonly<Partial<Record<WagerRewardKind, WagerRewardTerms>>>;
}

export interface WagerDefinition {
  readonly minStake: number;
  readonly maxStake: number;
  readonly stakeStep: number;
  readonly goldenEagles: boolean;
  readonly maxWins: number;
  readonly maxFails: number;
  readonly win?: StreakMode;
  readonly active?: StreakMode;
  /** Sorted by stage. */
  readonly rewards: readonly WagerReward[];
}

/** One category of a discount description: percentages by key, and by vehicle under "aircrafts". */
export interface DiscountCategory {
  readonly name: string;
  readonly keys: Readonly<Record<string, number>>;
  readonly vehicles: Readonly<Record<string, number>>;
}

export interface DiscountDefinition {
  readonly maxPurchases: number;
  readonly categories: readonly DiscountCategory[];
}

export interface ItemDefinition {
  readonly name: string;
  readonly type: string;
  readonly silverLions: number;
  readonly goldenEagles: number;
  readonly piecesPerPurchase: number;
  readonly purchaseFeature?: string;
  readonly lifetimeHours?: number;
  readonly lifetimeHoursAfterActivation?: number;
  /** Unix milliseconds. */
  readonly expiresAt?: number;
  readonly stacks: boolean;
  readonly spare?: SpareConditions;
  readonly booster?: BoosterDefinition;
  readonly wager?: WagerDefinition;
  readonly discount?: DiscountDefinition;
  /** External inventory craft-part itemdef id granted on recycling (299000..299004; implementation notes). */
  readonly recycleItemResult?: number;
}

export const itemCatalogue: Dataset<readonly ItemDefinition[]> = {
  id: 'item-catalogue',
  version: 3,
  extract: (source) => source.readBlk('char.vromfs.bin', ITEMS).blocks.flatMap(itemOf),
};

function itemOf(entry: BlkBlock): ItemDefinition[] {
  const type = stringField(entry, 'type');
  if (type === undefined) return [];
  const lifetimeHours = positive(numberField(entry, 'expiredTimeH'));
  const lifetimeHoursAfterActivation = positive(numberField(entry, 'expiredTimeHAfterActivation'));
  const expiresAt = utcTime(stringField(entry, 'expiredAt'));
  const purchaseFeature = stringField(entry, 'purchase_feature');
  const recycleItemResult = positive(numberField(entry, 'recycleItemResult'));
  const spare = spareOf(blockAt(entry, 'universalSpareParams'));
  const booster = boosterOf(blockAt(entry, 'rateBoosterParams'));
  const wager = wagerOf(blockAt(entry, 'wagerParams'));
  const discount = discountOf(blockAt(entry, 'personalDiscountsParams'));
  return [{
    name: entry.name,
    type,
    silverLions: Math.max(0, numberField(entry, 'cost') ?? 0),
    goldenEagles: Math.max(0, numberField(entry, 'costGold') ?? 0),
    piecesPerPurchase: Math.max(1, numberField(entry, 'sell_count_step') ?? 1),
    stacks: boolField(entry, 'canPacked') ?? false,
    ...(purchaseFeature ? { purchaseFeature } : {}),
    ...(lifetimeHours !== undefined ? { lifetimeHours } : {}),
    ...(lifetimeHoursAfterActivation !== undefined ? { lifetimeHoursAfterActivation } : {}),
    ...(expiresAt !== undefined ? { expiresAt } : {}),
    ...(recycleItemResult !== undefined ? { recycleItemResult } : {}),
    ...(spare ? { spare } : {}),
    ...(booster ? { booster } : {}),
    ...(wager ? { wager } : {}),
    ...(discount ? { discount } : {}),
  }];
}

function spareOf(params: BlkBlock | undefined): SpareConditions | undefined {
  if (!params) return undefined;
  const minRank = numberField(params, 'minRank');
  const maxRank = numberField(params, 'maxRank');
  return {
    spares: Math.max(1, numberField(params, 'numSpares') ?? 1),
    countries: stringList(params, 'country'),
    unitTypes: stringList(params, 'unitType'),
    ...(minRank !== undefined ? { minRank } : {}),
    ...(maxRank !== undefined ? { maxRank } : {}),
  };
}

function boosterOf(params: BlkBlock | undefined): BoosterDefinition | undefined {
  if (!params) return undefined;
  const event = blockAt(params, 'event');
  const stop = blockAt(params, 'stop');
  return {
    wpPercent: Math.max(0, numberField(params, 'wpRate') ?? 0),
    rpPercent: Math.max(0, numberField(params, 'xpRate') ?? 0),
    personal: boolField(params, 'personal') ?? true,
    minutesPerBattle: Math.max(0, numberField(params, 'spentInSessionTimeMin') ?? 0),
    ...(event ? { event: unlockModeOf(event) } : {}),
    stop: { type: stringField(stop, 'type') ?? 'sessionsStarted', count: Math.max(1, numberField(stop, 'num') ?? 1) },
  };
}

const REWARD_KINDS: Readonly<Record<string, WagerRewardKind>> = {
  rpRewardParams: 'rp', freeRpRewardParams: 'freeRp', wpRewardParams: 'wp', goldRewardParams: 'gold',
};

function wagerOf(params: BlkBlock | undefined): WagerDefinition | undefined {
  if (!params) return undefined;
  const win = blockAt(params, 'win');
  const active = blockAt(params, 'active');
  const rewards = (blockAt(params, 'winParams')?.blocks ?? []).filter((block) => block.name === 'reward').flatMap((reward): WagerReward[] => {
    const stage = numberField(reward, 'param') ?? 0;
    const terms: Partial<Record<WagerRewardKind, WagerRewardTerms>> = {};
    for (const [name, kind] of Object.entries(REWARD_KINDS)) {
      const value = findParam(reward, name)?.value;
      if (value?.type === 'point3' && value.value.some((part) => part !== 0)) terms[kind] = [value.value[0], value.value[1], value.value[2]];
    }
    return stage > 0 && Object.keys(terms).length > 0 ? [{ stage, terms }] : [];
  }).sort((a, b) => a.stage - b.stage);
  return {
    minStake: Math.max(0, numberField(params, 'minWager') ?? 0),
    maxStake: Math.max(0, numberField(params, 'maxWager') ?? 0),
    stakeStep: Math.max(1, numberField(params, 'wagerStep') ?? 1),
    goldenEagles: boolField(params, 'goldWager') ?? false,
    maxWins: Math.max(0, numberField(params, 'maxWins') ?? 0),
    maxFails: Math.max(0, numberField(params, 'maxFails') ?? 0),
    ...(win ? { win: unlockModeOf(win) } : {}),
    ...(active ? { active: unlockModeOf(active) } : {}),
    rewards,
  };
}

function discountOf(params: BlkBlock | undefined): DiscountDefinition | undefined {
  if (!params) return undefined;
  const description = blockAt(params, 'discountsDesc');
  return {
    maxPurchases: numberField(params, 'purchasesMaxCount') ?? 0,
    categories: (description?.blocks ?? []).map((category) => ({
      name: category.name,
      keys: intsOf(category),
      vehicles: intsOf(blockAt(category, 'aircrafts')),
    })),
  };
}

function intsOf(block: BlkBlock | undefined): Record<string, number> {
  if (!block) return {};
  return Object.fromEntries(block.params.flatMap((param) => param.value.type === 'int' ? [[param.name, param.value.value]] : []));
}

function positive(value: number | undefined): number | undefined {
  return value !== undefined && value > 0 ? value : undefined;
}

/** "YYYY-MM-DD hh:mm:ss" in UTC, as the scripts read it (getTimestampFromStringUtc). */
function utcTime(text: string | undefined): number | undefined {
  const match = text && /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text.trim());
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match.map(Number) as [number, number, number, number, number, number, number];
  return Date.UTC(year, month - 1, day, hour, minute, second);
}
