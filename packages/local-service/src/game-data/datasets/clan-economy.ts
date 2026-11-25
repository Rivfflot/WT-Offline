/**
 * Dataset: squadron creation, edit, member-limit upgrade, battalion-to-normal upgrade prices,
 * and free tag decorators from char.vromfs.bin config/warpoints.blk (implementation notes;
 * aces.exe 0x906fe0..0x907070; scripts/clans/clanType.nut).
 */
import { findBlock, type BlkBlock } from '@wto/blk';
import { numberField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const WARPOINTS = 'config/warpoints.blk';

export interface ClanEconomy {
  readonly normalCreateGold: number;
  readonly normalCreateSilver: number;
  readonly normalPrimaryEditGold: number;
  readonly normalPrimaryEditSilver: number;
  readonly normalSecondaryEditGold: number;
  readonly normalSecondaryEditSilver: number;
  readonly battalionCreateGold: number;
  readonly battalionCreateSilver: number;
  readonly battalionPrimaryEditGold: number;
  readonly battalionPrimaryEditSilver: number;
  readonly battalionSecondaryEditGold: number;
  readonly battalionSecondaryEditSilver: number;
  readonly battalionMembersUpgradeGold: number;
  readonly battalionMembersUpgradeStep: number;
  readonly battalionMembersUpgradeLimit: number;
  readonly upgradeBattalionToNormalGold: number;
  readonly upgradeBattalionToNormalSilver: number;
  readonly normalFreeDecorators: readonly string[];
  readonly battalionFreeDecorators: readonly string[];
}

export const clanEconomy: Dataset<ClanEconomy> = {
  id: 'clan-economy',
  version: 2,
  extract: (source) => {
    const wp = source.readBlk('char.vromfs.bin', WARPOINTS);
    return {
      normalCreateGold: numberField(wp, 'clanCreateGoldCost') ?? 2500,
      normalCreateSilver: numberField(wp, 'clanCreateWPCost') ?? 0,
      normalPrimaryEditGold: numberField(wp, 'costGoldPrimaryInfo') ?? 2500,
      normalPrimaryEditSilver: numberField(wp, 'costWPPrimaryInfo') ?? 0,
      normalSecondaryEditGold: numberField(wp, 'costGoldSecondaryInfo') ?? 0,
      normalSecondaryEditSilver: numberField(wp, 'costWPSecondaryInfo') ?? 0,
      battalionCreateGold: numberField(wp, 'battalionCreateGoldCost') ?? 0,
      battalionCreateSilver: numberField(wp, 'battalionCreateWPCost') ?? 1_000_000,
      battalionPrimaryEditGold: numberField(wp, 'battalionCostGoldPrimaryInfo') ?? 0,
      battalionPrimaryEditSilver: numberField(wp, 'battalionCostWPPrimaryInfo') ?? 1_000_000,
      battalionSecondaryEditGold: numberField(wp, 'battalionCostGoldSecondaryInfo') ?? 0,
      battalionSecondaryEditSilver: numberField(wp, 'battalionCostWPSecondaryInfo') ?? 0,
      battalionMembersUpgradeGold: numberField(wp, 'battalionMembersUpgradeCost') ?? 225,
      battalionMembersUpgradeStep: numberField(wp, 'battalionMembersUpgradeStep') ?? 10,
      battalionMembersUpgradeLimit: numberField(wp, 'battalionMembersUpgradeLimit') ?? 110,
      upgradeBattalionToNormalGold: numberField(wp, 'clanUpgradeCostGoldBattalionToNormal') ?? 2500,
      upgradeBattalionToNormalSilver: numberField(wp, 'clanUpgradeCostWPBattalionToNormal') ?? 0,
      normalFreeDecorators: readDecorList(findBlock(wp, 'clanTagDecorators'), ['--', '..', '==', '^^', '[]']),
      battalionFreeDecorators: readDecorList(findBlock(wp, 'battalionTagDecorators'), ['**']),
    };
  },
};

function readDecorList(block: BlkBlock | undefined, fallback: readonly string[]): readonly string[] {
  if (!block) return fallback;
  const values = block.params
    .filter((p) => p.name === 'decor' && p.value.type === 'string')
    .map((p) => (p.value as { type: 'string'; value: string }).value);
  return values.length > 0 ? values : fallback;
}
