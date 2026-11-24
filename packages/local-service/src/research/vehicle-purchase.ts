/**
 * Buying a vehicle (cln_buy_aircraft, implementation notes).
 *
 * The vehicle must be buyable (status "can buy"). Its price is config/wpcost.blk value
 * (silver lions) and costGold (golden eagles): the client prices it the same way
 * (wp_get_cost / wp_get_cost_gold, aces.exe 2.61.0.37 0x9158a0) and only applies discounts
 * from the price table, which the local service sends empty. The client sends the price it
 * showed; a different one is refused, as when a discount ended online. The parts of a split
 * vehicle come with it.
 */
import type { BlkBlock } from '@wto/blk';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { addOwnedVehicle } from '../profile/profile-hangar.ts';
import { currentStatus } from './research-state.ts';
import type { ResearchRules } from './research-rules.ts';
import { ACCEPTED, refused, type RuleOutcome } from './rule-outcome.ts';
import { VehicleStatus } from './vehicle-status.ts';

export function buyVehicle(profile: BlkBlock, rules: ResearchRules, vehicleName: string, offered: Price): RuleOutcome {
  const vehicle = rules.techTree.vehicle(vehicleName);
  if (!vehicle) return refused('BAD_PARAMS');
  if (currentStatus(profile, rules, vehicleName) !== VehicleStatus.CAN_BUY) return refused('NOT_AVAILABLE');
  const price: Price = { silverLions: vehicle.silverLions, goldenEagles: vehicle.goldenEagles };
  if (offered.silverLions !== price.silverLions || offered.goldenEagles !== price.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  addOwnedVehicle(profile, vehicle.name);
  for (const part of vehicle.parts) addOwnedVehicle(profile, part);
  return ACCEPTED;
}
