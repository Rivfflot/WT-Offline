/**
 * Dataset: what repairing each vehicle costs, char.vromfs.bin config/wpcost.blk:
 *
 *   <vehicle>{
 *     repairCost<Mode>:i            full repair cost (Mode = Arcade, Historical, Simulation)
 *     repairCostPerMin<Mode>:i      repair cost per minute of the vehicle's lifetime in a battle
 *     modifications{ <mod>{ repairCostCoef:r repairCostCoef<Mode>:r } }   added to the cost factor
 *   }
 *
 * The client reads the same fields: the full cost from the price table (cln_get_price_ex,
 * aircrafts/<vehicle>/repair/<mode>/cost, aces.exe 2.61.0.37 0x10517b0), times 1 + the
 * repairCostCoef<Mode> (else repairCostCoef) of each modification the player has (0x964900).
 */
import type { BlkBlock } from '@wto/blk';
import { blockAt, numberField } from './blk-fields.ts';
import type { Dataset } from './dataset.ts';

export const REPAIR_MODES = ['Arcade', 'Historical', 'Simulation'] as const;
export type RepairMode = (typeof REPAIR_MODES)[number];
export type PerRepairMode = Readonly<Record<RepairMode, number>>;

export interface VehicleRepair {
  readonly name: string;
  readonly cost: PerRepairMode;
  readonly costPerMin: PerRepairMode;
  /** Modifications with a repair cost coefficient. */
  readonly modCoefs: Readonly<Record<string, PerRepairMode>>;
}

export const vehicleRepair: Dataset<readonly VehicleRepair[]> = {
  id: 'vehicle-repair',
  version: 1,
  extract: (source) => source.readBlk('char.vromfs.bin', 'config/wpcost.blk').blocks.flatMap((vehicle): VehicleRepair[] => {
    const cost = perMode(vehicle, 'repairCost');
    if (REPAIR_MODES.every((mode) => cost[mode] <= 0)) return [];
    const modCoefs: Record<string, PerRepairMode> = {};
    for (const mod of blockAt(vehicle, 'modifications')?.blocks ?? []) {
      const base = numberField(mod, 'repairCostCoef');
      const coefs = Object.fromEntries(REPAIR_MODES.map((mode) => [mode, numberField(mod, `repairCostCoef${mode}`) ?? base ?? 0])) as Record<RepairMode, number>;
      if (REPAIR_MODES.some((mode) => coefs[mode] !== 0)) modCoefs[mod.name] = coefs;
    }
    return [{ name: vehicle.name, cost, costPerMin: perMode(vehicle, 'repairCostPerMin'), modCoefs }];
  }),
};

function perMode(vehicle: BlkBlock, prefix: string): PerRepairMode {
  return Object.fromEntries(REPAIR_MODES.map((mode) => [mode, Math.max(0, numberField(vehicle, `${prefix}${mode}`) ?? 0)])) as Record<RepairMode, number>;
}
