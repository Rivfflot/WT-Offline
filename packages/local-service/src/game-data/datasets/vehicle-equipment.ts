/**
 * Dataset: every vehicle's modifications, ammunition, weapon presets and spare, with their
 * research and purchase facts.
 *
 * char.vromfs.bin config/wpcost.blk, per vehicle:
 *   needBuyToOpenNextInTier<N>:i   researched modifications of tier N needed to open tier N+1
 *   modifications{ <name>{ tier:i reqExp:i value:i costGold:i openCostGold:i
 *                          reqModification:t (repeated) maxCount:i ammoCount:i ... } }
 *     Ammunition and expendables are modifications too (tier 0, maxCount, ammoCount).
 *   weapons{ <preset>{ value:i costGold:i maxCount:i reqModification:t ... } }
 *     Paid presets (bombs, rockets) are bought by the piece, up to maxCount; the rest are free,
 *     custom_presets (the custom preset slots) among them.
 *   spare{ value:i costGold:i }
 *
 * Only what the file says is recorded; what it means is the rules layer's (modifications/).
 */
import type { BlkBlock } from '@wto/blk';
import { findBlock } from '@wto/blk';
import { numberField, stringList } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const VEHICLE_ECONOMY = 'config/wpcost.blk';
/** wpcost.blk has needBuyToOpenNextInTier1..4; the modification tree has tiers 1..5 at most. */
const TIER_REQUIREMENT_COUNT = 4;

export interface ModificationFacts {
  readonly name: string;
  readonly tier: number;
  /** reqExp; 0 when the modification is not researched (ammunition, expendables, premium). */
  readonly researchPoints: number;
  readonly silverLions: number;
  readonly goldenEagles: number;
  /** openCostGold: golden eagles to get it without the research (scaled by progress, implementation notes). */
  readonly openGoldenEagles: number;
  /** reqModification, repeated: modifications that must be bought first. */
  readonly requires: readonly string[];
  /** maxCount; 0 when the modification is not counted (bought once). */
  readonly maxCount: number;
  /** ammoCount present: an ammunition belt or shell type. */
  readonly ammunition: boolean;
}

export interface WeaponFacts {
  readonly name: string;
  /** value: silver lions per piece. */
  readonly silverLions: number;
  readonly goldenEagles: number;
  /** maxCount; 0 when the preset is not bought by the piece. */
  readonly maxCount: number;
}

export interface VehicleEquipment {
  readonly vehicle: string;
  /** needBuyToOpenNextInTier1..4 (index 0 = tier 1). */
  readonly tierRequirements: readonly number[];
  readonly modifications: readonly ModificationFacts[];
  readonly weapons: readonly WeaponFacts[];
  /** spare; absent when the vehicle has no spare price. */
  readonly spare?: { readonly silverLions: number; readonly goldenEagles: number };
}

export const vehicleEquipment: Dataset<readonly VehicleEquipment[]> = {
  id: 'vehicle-equipment',
  version: 2,
  extract: (source) => source.readBlk('char.vromfs.bin', VEHICLE_ECONOMY).blocks.map(equipmentOf),
};

function equipmentOf(vehicle: BlkBlock): VehicleEquipment {
  const tierRequirements: number[] = [];
  for (let tier = 1; tier <= TIER_REQUIREMENT_COUNT; tier++) tierRequirements.push(numberField(vehicle, `needBuyToOpenNextInTier${tier}`) ?? 0);
  const spare = findBlock(vehicle, 'spare');
  return {
    vehicle: vehicle.name,
    tierRequirements,
    modifications: (findBlock(vehicle, 'modifications')?.blocks ?? []).map(modificationOf),
    weapons: (findBlock(vehicle, 'weapons')?.blocks ?? []).map(weaponOf),
    ...(spare ? { spare: { silverLions: numberField(spare, 'value') ?? 0, goldenEagles: numberField(spare, 'costGold') ?? 0 } } : {}),
  };
}

function modificationOf(modification: BlkBlock): ModificationFacts {
  return {
    name: modification.name,
    tier: numberField(modification, 'tier') ?? 0,
    researchPoints: numberField(modification, 'reqExp') ?? 0,
    silverLions: numberField(modification, 'value') ?? 0,
    goldenEagles: numberField(modification, 'costGold') ?? 0,
    openGoldenEagles: numberField(modification, 'openCostGold') ?? 0,
    requires: stringList(modification, 'reqModification'),
    maxCount: numberField(modification, 'maxCount') ?? 0,
    ammunition: numberField(modification, 'ammoCount') !== undefined,
  };
}

function weaponOf(entry: BlkBlock): WeaponFacts {
  return {
    name: entry.name,
    silverLions: numberField(entry, 'value') ?? 0,
    goldenEagles: numberField(entry, 'costGold') ?? 0,
    maxCount: numberField(entry, 'maxCount') ?? 0,
  };
}
