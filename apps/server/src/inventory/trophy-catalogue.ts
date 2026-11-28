/**
 * Classic trophies (`cln_get_price_ex` top-level `trophy{}` + `Common/trophy/<id>` prices)
 * and `cln_buy_trophy` rules (implementation notes; scripts/items/itemsClasses/itemTrophy.nut):
 * 1. Silver-Lion supply chests with native drop-chance display (`showChances:b=yes`, calculated
 *    by `calcTrophiesDropChance` at 0x1554dc0), using deterministic rank-and-country selection;
 * 2. Golden-Eagle direct-purchase prize-pool vehicles (`numTotal:i=1`, single `i{ unit:t }` prize,
 *    disabled automatically by `isPrizeUnitBought()` once owned).
 */
import type { BlkBlock, BlkParam } from '@wto/blk';
import type { ItemDefinition } from '../game-data/datasets/item-catalogue.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import type { ItemCatalogue } from '../items/item-catalogue.ts';
import { grantItem } from '../items/item-grants.ts';
import { addGoldenEagles, addSilverLions, canAfford, pay } from '../profile/profile-currency.ts';
import { addOwnedVehicle, ownsVehicle } from '../profile/profile-hangar.ts';
import { appendUserLog, EULT_OPEN_TROPHY, incrementTrophyOpenCount, trophyOpenCount } from '../profile/profile-trophies-log.ts';
import type { ServerTime } from '../profile/server-time.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import { pickAcrossCountries } from './chest-defs.ts';
import { pickWeighted } from './inventory-rules.ts';
import type { GroupWeight, SupplyTrophySpec, TrophyPrizeSpec, TrophyTuning } from './trophy-tuning.ts';

export type TrophyPrize =
  | { readonly kind: 'warpoints'; readonly amount: number; readonly weight: number }
  | { readonly kind: 'gold'; readonly amount: number; readonly weight: number }
  | { readonly kind: 'item'; readonly itemName: string; readonly count: number; readonly weight: number }
  | { readonly kind: 'unit'; readonly unitName: string; readonly parts: readonly string[]; readonly weight: number };

export interface TrophyDefinition {
  readonly id: string;
  readonly iconStyle: string;
  readonly silverLions: number;
  readonly goldenEagles: number;
  readonly showChances: boolean;
  readonly repeatable: boolean;
  readonly instantOpening: boolean;
  readonly numTotal: number;
  readonly countryFlag?: string;
  readonly prizes: readonly TrophyPrize[];
}

export class TrophyCatalogue {
  readonly #trophies: readonly TrophyDefinition[];
  readonly #byId = new Map<string, TrophyDefinition>();

  constructor(vehicles: readonly CatalogueVehicle[], classicItems: readonly ItemDefinition[], tuning: TrophyTuning) {
    const eventVehicles = vehicles
      .filter((v) => v.event && !v.marketplaceItemdefId && !v.onlyShownWhenOwned && v.inTechTree)
      .sort((a, b) => (a.rank - b.rank) || a.country.localeCompare(b.country) || a.name.localeCompare(b.name));
    const pools: PrizePools = { eventVehicles, classicItems };
    this.#trophies = [
      ...tuning.supplyTrophies.map((spec) => supplyTrophy(spec, pools)),
      ...eventVehicles.map((vehicle) => directVehicleTrophy(vehicle, tuning.directVehicleGoldenEagles)),
    ];
    for (const trophy of this.#trophies) this.#byId.set(trophy.id, trophy);
  }

  all(): readonly TrophyDefinition[] {
    return this.#trophies;
  }

  byId(id: string): TrophyDefinition | undefined {
    return this.#byId.get(id);
  }
}

interface PrizePools {
  /** Event vehicles not sold on the marketplace, sorted by (rank, country, name). */
  readonly eventVehicles: readonly CatalogueVehicle[];
  readonly classicItems: readonly ItemDefinition[];
}

function supplyTrophy(spec: SupplyTrophySpec, pools: PrizePools): TrophyDefinition {
  return {
    id: spec.id,
    iconStyle: spec.iconStyle,
    silverLions: spec.silverLions,
    goldenEagles: spec.goldenEagles,
    showChances: true,
    repeatable: true,
    instantOpening: false,
    numTotal: 0,
    prizes: spec.prizes.flatMap((prize) => resolvePrize(spec.id, prize, pools)),
  };
}

/** Turn one prize entry of the tuning file into concrete prizes. */
function resolvePrize(trophyId: string, spec: TrophyPrizeSpec, pools: PrizePools): TrophyPrize[] {
  switch (spec.kind) {
    case 'silverLions':
      return [{ kind: 'warpoints', amount: spec.amount, weight: spec.weight }];
    case 'goldenEagles':
      return [{ kind: 'gold', amount: spec.amount, weight: spec.weight }];
    case 'item':
      if (!pools.classicItems.some((item) => item.name === spec.item)) {
        throw new Error(`tuning file trophies.jsonc: ${trophyId} names item ${spec.item}, which config/items.blk of this game version does not have`);
      }
      return [{ kind: 'item', itemName: spec.item, count: spec.count, weight: spec.weight }];
    case 'itemsOfType': {
      const names = pools.classicItems
        .filter((item) => item.type === spec.itemType && item.expiresAt === undefined)
        .map((item) => item.name)
        .sort((a, b) => a.localeCompare(b))
        .slice(0, spec.pick);
      const weight = weightEach(spec.weight, names.length);
      return names.map((itemName): TrophyPrize => ({ kind: 'item', itemName, count: spec.count, weight }));
    }
    case 'eventVehicles': {
      const inRange = pools.eventVehicles.filter((v) => v.rank >= spec.minRank && v.rank <= spec.maxRank);
      const picked = pickAcrossCountries(inRange, spec.pick);
      const weight = weightEach(spec.weight, picked.length);
      return picked.map((v): TrophyPrize => ({ kind: 'unit', unitName: v.name, parts: v.parts, weight }));
    }
  }
}

function weightEach(weight: GroupWeight, count: number): number {
  if ('each' in weight) return weight.each;
  return count > 0 ? weight.total / count : 0;
}

function directVehicleTrophy(vehicle: CatalogueVehicle, goldenEagles: number): TrophyDefinition {
  return {
    id: `wto_prize_unit_${vehicle.name}`,
    iconStyle: 'ammo_box',
    silverLions: 0,
    goldenEagles,
    showChances: false,
    repeatable: false,
    instantOpening: true,
    numTotal: 1,
    countryFlag: vehicle.country,
    prizes: [{ kind: 'unit', unitName: vehicle.name, parts: vehicle.parts, weight: 100 }],
  };
}

export function buyTrophy(
  profile: BlkBlock,
  trophies: TrophyCatalogue,
  classicItems: ItemCatalogue,
  trophyId: string,
  offeredWp: number,
  offeredGold: number,
  now: ServerTime,
): RuleOutcome {
  const trophy = trophies.byId(trophyId);
  if (!trophy || trophy.prizes.length === 0) return refused('BAD_PARAMS');
  if (offeredWp !== trophy.silverLions || offeredGold !== trophy.goldenEagles) return refused('PRICE_CHANGED');
  if (trophy.numTotal > 0 && !trophy.repeatable && trophyOpenCount(profile, trophy.id) >= trophy.numTotal) {
    return refused('NOT_AVAILABLE');
  }
  if (trophy.prizes.length === 1 && trophy.prizes[0]!.kind === 'unit' && ownsVehicle(profile, trophy.prizes[0]!.unitName)) {
    return refused('NOT_AVAILABLE');
  }

  const price = { silverLions: trophy.silverLions, goldenEagles: trophy.goldenEagles };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

  const eligible = trophy.prizes.filter((prize) => prize.kind !== 'unit' || !ownsVehicle(profile, prize.unitName));
  const chosen = pickWeighted(eligible.length > 0 ? eligible : trophy.prizes);

  pay(profile, price);
  const openSeq = incrementTrophyOpenCount(profile, trophy.id, 1);
  const logBody = applyTrophyPrize(profile, classicItems, trophy.id, openSeq, chosen, now);
  appendUserLog(profile, { type: EULT_OPEN_TROPHY, timeSec: Math.floor(Date.now() / 1000), bodyParams: logBody });
  return ACCEPTED;
}

function applyTrophyPrize(
  profile: BlkBlock,
  classicItems: ItemCatalogue,
  trophyId: string,
  openSeq: number,
  chosen: TrophyPrize,
  now: ServerTime,
): BlkParam[] {
  const logBody: BlkParam[] = [
    { name: 'id', value: { type: 'string', value: trophyId } },
    { name: 'trophyItemId', value: { type: 'int', value: openSeq } },
  ];
  switch (chosen.kind) {
    case 'warpoints':
      addSilverLions(profile, chosen.amount);
      logBody.push({ name: 'warpoints', value: { type: 'int', value: chosen.amount } });
      break;
    case 'gold':
      addGoldenEagles(profile, chosen.amount);
      logBody.push({ name: 'gold', value: { type: 'int', value: chosen.amount } });
      break;
    case 'item': {
      const def = classicItems.item(chosen.itemName);
      if (def) grantItem(profile, def, chosen.count, now);
      logBody.push(
        { name: 'item', value: { type: 'string', value: chosen.itemName } },
        { name: 'count', value: { type: 'int', value: chosen.count } },
      );
      break;
    }
    case 'unit':
      addOwnedVehicle(profile, chosen.unitName);
      for (const part of chosen.parts) addOwnedVehicle(profile, part);
      logBody.push(
        { name: 'unit', value: { type: 'string', value: chosen.unitName } },
        { name: 'count', value: { type: 'int', value: 1 } },
      );
      break;
  }
  return logBody;
}
