/**
 * The player's boosters and wager in a battle's settlement, on the profile side: which are active
 * (profile/profile-items.ts), what the battle used of them and the user logs the client shows.
 *
 * Boosters: items/<uid>/progress:i is the stop condition's progress (client reader aces.exe
 * 2.61.0.37 0x946360; the scripts read invBlk.progress, itemBooster.nut). A used-up booster is
 * removed with an EULT_REMOVE_ITEM log (reason "consumed", which the client words "Item ... has
 * been consumed"; inferred that the server uses it for boosters).
 * Wager: items/<uid>/numWins:i numBattles:i wager:i lastWinRoomId:i64 (reader 0x969c40). Every
 * counted battle logs EULT_CHARD_AWARD { rewardType id uid numWins numFails [wpEarned goldEarned] }
 * in the battle's room (debriefingFull.nut getDebriefingActiveWager reads it; userlogData.nut
 * shows it as a popup); "name" = "<rewardType>Desc", the lang keys userlog/WagerWinDesc ... (inferred).
 * An ended wager is removed with an EULT_REMOVE_ITEM log { itemType="wager" wpEarned goldEarned }
 * (userlogviewdata.nut shows its "Award").
 */
import { setParam, type BlkBlock, type BlkParam } from '@wto/blk';
import type { WagerDefinition } from '../game-data/datasets/item-catalogue.ts';
import type { ItemCatalogue } from '../items/item-catalogue.ts';
import { addGoldenEagles, addSilverLions } from '../profile/profile-currency.ts';
import { activeUids, itemRecord, ownedItem, removeItem } from '../profile/profile-items.ts';
import { addFreeResearchPoints } from '../profile/profile-research-points.ts';
import { appendUserLog, EULT_CHARD_AWARD, EULT_REMOVE_ITEM } from '../profile/profile-trophies-log.ts';
import { intField } from '../profile/blk-fields.ts';
import type { ActiveBooster, BoosterUse } from './battle-boosters.ts';
import type { WagerBattleOutcome, WagerState } from './battle-wager.ts';

export interface LogTarget {
  readonly timeSec: number;
  readonly roomId: bigint;
}

export function activeBattleBoosters(profile: BlkBlock, catalogue: ItemCatalogue): ActiveBooster[] {
  return activeUids(profile, 'itemActiveBoosters').flatMap((uid): ActiveBooster[] => {
    const owned = ownedItem(profile, uid);
    const booster = owned && catalogue.item(owned.id)?.booster;
    const record = itemRecord(profile, uid);
    if (!owned || !booster || !record) return [];
    return [{ uid, id: owned.id, booster, progress: intField(record, 'progress') }];
  });
}

export function recordBoosterUses(profile: BlkBlock, uses: readonly BoosterUse[], log: LogTarget): void {
  for (const { booster, progress, finished } of uses) {
    if (finished) {
      removeItem(profile, booster.uid);
      appendUserLog(profile, { type: EULT_REMOVE_ITEM, timeSec: log.timeSec, roomId: log.roomId, bodyParams: [
        str('id', booster.id), str('uid', booster.uid), str('itemType', 'rateBooster'), str('reason', 'consumed'),
      ] });
    } else {
      const record = itemRecord(profile, booster.uid);
      if (record) setParam(record, 'progress', { type: 'int', value: progress });
    }
  }
}

export interface ActiveWager {
  readonly uid: string;
  readonly id: string;
  readonly wager: WagerDefinition;
  readonly state: WagerState;
}

export function activeWager(profile: BlkBlock, catalogue: ItemCatalogue): ActiveWager | undefined {
  const uid = activeUids(profile, 'itemActiveWagers')[0];
  const owned = uid === undefined ? undefined : ownedItem(profile, uid);
  const wager = owned && catalogue.item(owned.id)?.wager;
  const record = uid === undefined ? undefined : itemRecord(profile, uid);
  if (!uid || !owned || !wager || !record) return undefined;
  return {
    uid,
    id: owned.id,
    wager,
    state: { stake: intField(record, 'wager'), numWins: intField(record, 'numWins'), numBattles: intField(record, 'numBattles') },
  };
}

/** Writes the battle's wager outcome, pays an ended wager's reward and logs it. */
export function recordWagerBattle(profile: BlkBlock, wager: ActiveWager, outcome: WagerBattleOutcome, log: LogTarget): void {
  const { reward } = outcome;
  const earned: BlkParam[] = [
    ...(reward.wp ? [int('wpEarned', reward.wp)] : []),
    ...(reward.gold ? [int('goldEarned', reward.gold)] : []),
  ];
  appendUserLog(profile, { type: EULT_CHARD_AWARD, timeSec: log.timeSec, roomId: log.roomId, bodyParams: [
    str('rewardType', outcome.result), str('name', `${outcome.result}Desc`), str('id', wager.id), str('uid', wager.uid),
    int('numWins', outcome.numWins), int('numFails', outcome.numFails), ...earned,
  ] });
  if (!outcome.ended) {
    const record = itemRecord(profile, wager.uid);
    if (!record) return;
    setParam(record, 'numWins', { type: 'int', value: outcome.numWins });
    setParam(record, 'numBattles', { type: 'int', value: outcome.numBattles });
    if (outcome.numWins > wager.state.numWins) setParam(record, 'lastWinRoomId', { type: 'int64', value: log.roomId });
    return;
  }
  if (reward.wp) addSilverLions(profile, reward.wp);
  if (reward.gold) addGoldenEagles(profile, reward.gold);
  if (reward.freeRp) addFreeResearchPoints(profile, reward.freeRp);
  // rpRewardParams: no 2.61.0.37 wager has it, and where such points would go is not known.
  removeItem(profile, wager.uid);
  appendUserLog(profile, { type: EULT_REMOVE_ITEM, timeSec: log.timeSec, roomId: log.roomId, bodyParams: [
    str('id', wager.id), str('uid', wager.uid), str('itemType', 'wager'), str('reason', 'consumed'), ...earned,
  ] });
}

function str(name: string, value: string): BlkParam {
  return { name, value: { type: 'string', value } };
}

function int(name: string, value: number): BlkParam {
  return { name, value: { type: 'int', value } };
}
