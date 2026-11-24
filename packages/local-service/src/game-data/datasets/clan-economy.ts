/**
 * Dataset: squadron creation, edit, member-limit upgrade, and battalion-to-normal upgrade
 * prices from char.vromfs.bin config/warpoints.blk (implementation notes; scripts/clans/clanType.nut).
 */
import { numberField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const WARPOINTS = 'config/warpoints.blk';

export interface ClanEconomy {
  readonly normalCreateGold: number;
  readonly normalCreateSilver: number;
  readonly battalionCreateGold: number;
  readonly battalionCreateSilver: number;
  readonly battalionPrimaryEditGold: number;
  readonly battalionPrimaryEditSilver: number;
  readonly battalionMembersUpgradeGold: number;
  readonly battalionMembersUpgradeStep: number;
  readonly battalionMembersUpgradeLimit: number;
  readonly upgradeBattalionToNormalGold: number;
  readonly upgradeBattalionToNormalSilver: number;
}

export const clanEconomy: Dataset<ClanEconomy> = {
  id: 'clan-economy',
  version: 1,
  extract: (source) => {
    const wp = source.readBlk('char.vromfs.bin', WARPOINTS);
    return {
      normalCreateGold: numberField(wp, 'clanCreateGoldCost') ?? 2500,
      normalCreateSilver: numberField(wp, 'clanCreateWPCost') ?? 0,
      battalionCreateGold: numberField(wp, 'battalionCreateGoldCost') ?? 0,
      battalionCreateSilver: numberField(wp, 'battalionCreateWPCost') ?? 1_000_000,
      battalionPrimaryEditGold: numberField(wp, 'battalionCostGoldPrimaryInfo') ?? 0,
      battalionPrimaryEditSilver: numberField(wp, 'battalionCostWPPrimaryInfo') ?? 1_000_000,
      battalionMembersUpgradeGold: numberField(wp, 'battalionMembersUpgradeCost') ?? 225,
      battalionMembersUpgradeStep: numberField(wp, 'battalionMembersUpgradeStep') ?? 10,
      battalionMembersUpgradeLimit: numberField(wp, 'battalionMembersUpgradeLimit') ?? 110,
      upgradeBattalionToNormalGold: numberField(wp, 'clanUpgradeCostGoldBattalionToNormal') ?? 2500,
      upgradeBattalionToNormalSilver: numberField(wp, 'clanUpgradeCostWPBattalionToNormal') ?? 0,
    };
  },
};
