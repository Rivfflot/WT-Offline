/**
 * Dataset: the unlocks that vehicles depend on, with their conditions.
 *
 * char.vromfs.bin config/unlocks.blk: unlockable{ id:t type:t mode{ type:t ... } }. The
 * conditions of type char_* are checked by the char server, which then records the unlock in
 * the profile. Taken here: the unlocks config/shop.blk names as a vehicle's reqUnlock, every
 * unlock of type "aircraft" (earning one gives the vehicle of the same name), and every
 * unlock those name in their conditions, transitively (2.61.0.37: 73 roots, 131 in all).
 *
 * Mode parameters kept, as written:
 *   char_unlocks           num:i, unlock:t (repeated)
 *   char_aircrafts_in_era  country:t, era:i, num:i, unitClass:t (repeated), rankExactly:b,
 *                          premium:b, clanUnits:b
 *   char_player_era        country:t, era:i, unitClass:t
 * A mode with condition{} sub-blocks is marked: those conditions (first battle, login time
 * ...) belong to other features.
 */
import type { BlkBlock } from '@wto/blk';
import { boolField, numberField, stringField, stringList } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

const UNLOCKS = 'config/unlocks.blk';
const SHOP = 'config/shop.blk';
/** Unlocks of this type give the vehicle named by the unlock's id. */
export const VEHICLE_UNLOCK_TYPE = 'aircraft';

export interface UnlockMode {
  readonly type: string;
  readonly num?: number;
  readonly unlocks: readonly string[];
  readonly country?: string;
  readonly era?: number;
  readonly unitClasses: readonly string[];
  readonly rankExactly?: boolean;
  readonly premium?: boolean;
  readonly clanUnits?: boolean;
  readonly hasOtherConditions: boolean;
}

export interface UnlockDefinition {
  readonly id: string;
  readonly type: string;
  readonly modes: readonly UnlockMode[];
}

export const vehicleUnlocks: Dataset<readonly UnlockDefinition[]> = {
  id: 'vehicle-unlocks',
  version: 1,
  extract: (source) => {
    const definitions = new Map<string, UnlockDefinition>();
    for (const block of source.readBlk('char.vromfs.bin', UNLOCKS).blocks) {
      if (block.name !== 'unlockable') continue;
      const id = stringField(block, 'id');
      if (id && !definitions.has(id)) definitions.set(id, unlockDefinition(id, block));
    }
    const roots = [
      ...requiredUnlocks(source.readBlk('char.vromfs.bin', SHOP)),
      ...[...definitions.values()].filter((definition) => definition.type === VEHICLE_UNLOCK_TYPE).map((definition) => definition.id),
    ];
    const kept = new Map<string, UnlockDefinition>();
    const pending = [...roots];
    while (pending.length) {
      const definition = definitions.get(pending.pop()!);
      if (!definition || kept.has(definition.id)) continue;
      kept.set(definition.id, definition);
      for (const mode of definition.modes) pending.push(...mode.unlocks);
    }
    return [...kept.values()];
  },
};

function unlockDefinition(id: string, block: BlkBlock): UnlockDefinition {
  return { id, type: stringField(block, 'type') ?? '', modes: block.blocks.filter((child) => child.name === 'mode').map(unlockMode) };
}

function unlockMode(mode: BlkBlock): UnlockMode {
  const optional = {
    num: numberField(mode, 'num'),
    country: stringField(mode, 'country'),
    era: numberField(mode, 'era'),
    rankExactly: boolField(mode, 'rankExactly'),
    premium: boolField(mode, 'premium'),
    clanUnits: boolField(mode, 'clanUnits'),
  };
  return {
    type: stringField(mode, 'type') ?? '',
    unlocks: stringList(mode, 'unlock'),
    unitClasses: stringList(mode, 'unitClass'),
    hasOtherConditions: mode.blocks.some((child) => child.name === 'condition'),
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
  };
}

function requiredUnlocks(shop: BlkBlock): string[] {
  const found: string[] = [];
  const walk = (block: BlkBlock): void => {
    const unlock = stringField(block, 'reqUnlock');
    if (unlock) found.push(unlock);
    block.blocks.forEach(walk);
  };
  shop.blocks.forEach(walk);
  return found;
}
