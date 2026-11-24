/**
 * Dataset: crew skills, skill point packs and per-vehicle crew training prices
 *.
 *
 * char.vromfs.bin config/crew_skills.blk
 *   crew_skills{ <page>{ type:t <skill>{ skill_level_exp{ level1:i ... levelN:i } } } }
 *   levelN is the skill point cost of level N (the scripts add them up into costTbl).
 * char.vromfs.bin config/warpoints.blk
 *   crewSkillPointsCost{ <pack>{ costGold:i crewExp:i } }
 * char.vromfs.bin config/wpcost.blk, per vehicle
 *   trainCost:i (training a crew, silver lions), train2Cost:i (expert, silver lions),
 *   train3Cost_gold:i (ace, golden eagles)
 */
import type { BlkBlock } from '@wto/blk';
import { findBlock } from '@wto/blk';
import { numberField, stringField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

export interface SkillFacts {
  readonly name: string;
  /** Cost of each level, index 0 = level 1; the length is the maximum level. */
  readonly levelCosts: readonly number[];
}

export interface SkillPage {
  readonly name: string;
  readonly type: string;
  readonly skills: readonly SkillFacts[];
}

export interface SkillPointPack {
  readonly name: string;
  readonly goldenEagles: number;
  readonly points: number;
}

export interface CrewTrainingPrices {
  readonly vehicle: string;
  readonly training: number;
  readonly expert: number;
  readonly aceGoldenEagles: number;
}

export interface CrewSkillData {
  readonly pages: readonly SkillPage[];
  readonly packs: readonly SkillPointPack[];
  readonly training: readonly CrewTrainingPrices[];
}

export const crewSkillData: Dataset<CrewSkillData> = {
  id: 'crew-skills',
  version: 1,
  extract: (source) => {
    const skills = findBlock(source.readBlk('char.vromfs.bin', 'config/crew_skills.blk'), 'crew_skills');
    const packs = findBlock(source.readBlk('char.vromfs.bin', 'config/warpoints.blk'), 'crewSkillPointsCost');
    return {
      pages: (skills?.blocks ?? []).map(pageOf),
      packs: (packs?.blocks ?? []).map((pack) => ({ name: pack.name, goldenEagles: numberField(pack, 'costGold') ?? 0, points: numberField(pack, 'crewExp') ?? 0 })),
      training: source.readBlk('char.vromfs.bin', 'config/wpcost.blk').blocks.map((vehicle) => ({
        vehicle: vehicle.name,
        training: numberField(vehicle, 'trainCost') ?? 0,
        expert: numberField(vehicle, 'train2Cost') ?? 0,
        aceGoldenEagles: numberField(vehicle, 'train3Cost_gold') ?? 0,
      })),
    };
  },
};

function pageOf(page: BlkBlock): SkillPage {
  return {
    name: page.name,
    type: stringField(page, 'type') ?? '',
    skills: page.blocks.map((skill) => {
      const levels = findBlock(skill, 'skill_level_exp');
      const levelCosts: number[] = [];
      for (let level = 1; levels && numberField(levels, `level${level}`) !== undefined; level++) levelCosts.push(numberField(levels, `level${level}`)!);
      return { name: skill.name, levelCosts };
    }),
  };
}
