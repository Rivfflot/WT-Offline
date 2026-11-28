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
  version: 3,
  extract: (source) => {
    const wp = source.readBlk('char.vromfs.bin', WARPOINTS);
    const required = (key: string): number => {
      const value = numberField(wp, key);
      if (value === undefined) throw new Error(`${WARPOINTS} has no ${key}; this game build differs from the verified ones`);
      return value;
    };
    // scripts/clans/clanType.nut reads these costs as `blk?[name] ?? 0`; 2.61.0.37 has no
    // clanCreateWPCost, costWPPrimaryInfo or costWPSecondaryInfo, so they are 0 there too.
    const clientDefaultZero = (key: string): number => numberField(wp, key) ?? 0;
    return {
      normalCreateGold: required('clanCreateGoldCost'),
      normalCreateSilver: clientDefaultZero('clanCreateWPCost'),
      normalPrimaryEditGold: clientDefaultZero('costGoldPrimaryInfo'),
      normalPrimaryEditSilver: clientDefaultZero('costWPPrimaryInfo'),
      normalSecondaryEditGold: required('costGoldSecondaryInfo'),
      normalSecondaryEditSilver: clientDefaultZero('costWPSecondaryInfo'),
      battalionCreateGold: required('battalionCreateGoldCost'),
      battalionCreateSilver: clientDefaultZero('battalionCreateWPCost'),
      battalionPrimaryEditGold: clientDefaultZero('battalionCostGoldPrimaryInfo'),
      battalionPrimaryEditSilver: required('battalionCostWPPrimaryInfo'),
      battalionSecondaryEditGold: required('battalionCostGoldSecondaryInfo'),
      battalionSecondaryEditSilver: required('battalionCostWPSecondaryInfo'),
      battalionMembersUpgradeGold: required('battalionMembersUpgradeCost'),
      battalionMembersUpgradeStep: required('battalionMembersUpgradeStep'),
      battalionMembersUpgradeLimit: required('battalionMembersUpgradeLimit'),
      upgradeBattalionToNormalGold: required('clanUpgradeCostGoldBattalionToNormal'),
      upgradeBattalionToNormalSilver: clientDefaultZero('clanUpgradeCostWPBattalionToNormal'),
      normalFreeDecorators: readDecorList(wp, 'clanTagDecorators'),
      battalionFreeDecorators: readDecorList(wp, 'battalionTagDecorators'),
    };
  },
};

function readDecorList(wp: BlkBlock, blockName: string): readonly string[] {
  const block = findBlock(wp, blockName);
  if (!block) throw new Error(`${WARPOINTS} has no ${blockName}; this game build differs from the verified ones`);
  return block.params.flatMap((p) => (p.name === 'decor' && p.value.type === 'string' ? [p.value.value] : []));
}
