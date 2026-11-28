/**
 * Vehicle types as the client numbers and names them.
 *
 * Numbers: the ES unit type the scripts send (getEsUnitType; cln_set_researchable "type").
 * Names: the table at aces.exe 2.61.0.37 0x72b6d98 / 0x72b6d58, used in the profile's
 * parameter names (eras "<type>_<country>", researchUnits "currUnit<type>"). The type of a
 * vehicle comes from its wpcost.blk unitClass, mapped as EconomicState::getUnitType does
 * (0x911750, class table 0x72b6338).
 */

export const VEHICLE_TYPES = ['Aircraft', 'Tank', 'Ship', 'Helicopter', 'Boat', 'Human', 'Transport'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

const TYPE_OF_CLASS: Readonly<Record<string, VehicleType>> = {
  exp_fighter: 'Aircraft',
  exp_bomber: 'Aircraft',
  exp_assault: 'Aircraft',
  exp_tank: 'Tank',
  exp_heavy_tank: 'Tank',
  exp_tank_destroyer: 'Tank',
  exp_SPAA: 'Tank',
  exp_ship: 'Ship',
  exp_destroyer: 'Ship',
  exp_cruiser: 'Ship',
  exp_torpedo_boat: 'Boat',
  exp_gun_boat: 'Boat',
  exp_torpedo_gun_boat: 'Boat',
  exp_submarine_chaser: 'Boat',
  exp_naval_ferry_barge: 'Boat',
  exp_helicopter: 'Helicopter',
  exp_human: 'Human',
  exp_transport: 'Transport',
};

/** The tech-tree branches of config/shop.blk, as the stock scripts pair them (scripts/unit/unitTypesList.nut armyId). */
const TYPE_OF_BRANCH: Readonly<Record<string, VehicleType>> = {
  aviation: 'Aircraft',
  army: 'Tank',
  ships: 'Ship',
  helicopters: 'Helicopter',
  boats: 'Boat',
};

export function vehicleTypeOfClass(unitClass: string): VehicleType | undefined {
  return TYPE_OF_CLASS[unitClass];
}

export function vehicleTypeOfBranch(branch: string): VehicleType {
  const type = TYPE_OF_BRANCH[branch];
  if (!type) throw new Error(`unknown tech-tree branch: ${branch}`);
  return type;
}

export function vehicleTypeById(id: number): VehicleType | undefined {
  return VEHICLE_TYPES[id];
}
