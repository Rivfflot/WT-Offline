/**
 * Buying a vehicle (cln_buy_aircraft, implementation notes).
 *
 * The vehicle must be buyable (status "can buy"). Its price is config/wpcost.blk value
 * (silver lions) and costGold (golden eagles), less the best active personal discount: the
 * client prices it the same way (wp_get_cost / wp_get_cost_gold, aces.exe 2.61.0.37 0x9158a0;
 * implementation notes; the price table itself has no discounts). The client sends the price
 * it showed; a different one is refused, as when a discount ended online. A purchase made with
 * a discount counts against that discount item. The parts of a split vehicle come with it.
 */
import type { BlkBlock } from '@wto/blk';
import { discountedPrice, recordDiscountUse, vehicleDiscount } from '../items/personal-discounts.ts';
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
  const discount = vehicleDiscount(profile, vehicle);
  const price = discountedPrice({ silverLions: vehicle.silverLions, goldenEagles: vehicle.goldenEagles }, discount.percent);
  if (offered.silverLions !== price.silverLions || offered.goldenEagles !== price.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  if (discount.uid !== undefined) recordDiscountUse(profile, discount.uid);
  addOwnedVehicle(profile, vehicle.name);
  for (const part of vehicle.parts) addOwnedVehicle(profile, part);
  return ACCEPTED;
}
