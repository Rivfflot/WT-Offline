/**
 * Buying spares (cln_buy_spare_aircrafts: aircraft:t count:i cost:i costGold:i, scripts
 * weaponry/weaponsPurchase.nut): the wpcost.blk spare price times the amount, added to
 * hangar/<vehicle>/spareAircraftsCount, at most MAX_SPARE_AMOUNT (scripts
 * weaponry/weaponryConsts.nut).
 */
import type { BlkBlock } from '@wto/blk';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { ownsVehicle } from '../profile/profile-hangar.ts';
import { setSpareCount, spareCount } from '../profile/profile-vehicle-state.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';

export const MAX_SPARE_AMOUNT = 100;

export function buySpares(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicle: string, amount: number, offered: Price): RuleOutcome {
  const spare = catalogue.vehicle(vehicle)?.spare;
  if (!spare || !ownsVehicle(profile, vehicle) || amount < 1) return refused('BAD_PARAMS');
  const owned = spareCount(profile, vehicle);
  if (owned + amount > MAX_SPARE_AMOUNT) return refused('NOT_AVAILABLE');
  const price: Price = { silverLions: spare.silverLions * amount, goldenEagles: spare.goldenEagles * amount };
  if (price.silverLions !== offered.silverLions || price.goldenEagles !== offered.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  setSpareCount(profile, vehicle, owned + amount);
  return ACCEPTED;
}
