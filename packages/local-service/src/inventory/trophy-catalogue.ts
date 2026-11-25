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

export const DIRECT_UNIT_GOLD_BY_RANK: Readonly<Record<number, number>> = {
  1: 850,
  2: 1450,
  3: 2600,
  4: 4880,
  5: 6980,
  6: 8380,
  7: 9650,
  8: 10900,
};

export class TrophyCatalogue {
  readonly #trophies: readonly TrophyDefinition[];
  readonly #byId = new Map<string, TrophyDefinition>();

  constructor(vehicles: readonly CatalogueVehicle[], classicItems: readonly ItemDefinition[]) {
    const boosterIds = classicItems
      .filter((item) => item.type === 'rateBooster' && item.expiresAt === undefined)
      .map((item) => item.name)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 6);
    const hasUniversalSpare = classicItems.some((item) => item.name === 'item_universal_spare');

    const sortedEventVehicles = vehicles
      .filter((v) => v.event && !v.marketplaceItemdefId && !v.onlyShownWhenOwned && v.inTechTree)
      .sort((a, b) => (a.rank - b.rank) || a.country.localeCompare(b.country) || a.name.localeCompare(b.name));

    const silverUnits = pickAcrossCountries(sortedEventVehicles.filter((v) => v.rank <= 3), 4);
    const veteranUnits = pickAcrossCountries(sortedEventVehicles.filter((v) => v.rank >= 4), 6);

    this.#trophies = [
      buildSilverSupplyTrophy(silverUnits, boosterIds, hasUniversalSpare),
      buildVeteranSupplyTrophy(veteranUnits.length ? veteranUnits : silverUnits, boosterIds, hasUniversalSpare),
      ...sortedEventVehicles.map(buildDirectUnitTrophy),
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

function buildSilverSupplyTrophy(units: readonly CatalogueVehicle[], boosterIds: readonly string[], hasSpare: boolean): TrophyDefinition {
  return {
    id: 'wto_silver_supply_trophy',
    iconStyle: 'small_wooden_box',
    silverLions: 50_000,
    goldenEagles: 0,
    showChances: true,
    repeatable: true,
    instantOpening: false,
    numTotal: 0,
    prizes: [
      ...units.map((v): TrophyPrize => ({ kind: 'unit', unitName: v.name, parts: v.parts, weight: 2 })),
      { kind: 'warpoints', amount: 250_000, weight: 8 },
      { kind: 'warpoints', amount: 75_000, weight: 20 },
      { kind: 'warpoints', amount: 25_000, weight: 35 },
      ...(hasSpare ? [{ kind: 'item', itemName: 'item_universal_spare', count: 3, weight: 25 } as const] : []),
      ...boosterIds.map((itemName): TrophyPrize => ({ kind: 'item', itemName, count: 1, weight: 20 })),
    ],
  };
}

function buildVeteranSupplyTrophy(units: readonly CatalogueVehicle[], boosterIds: readonly string[], hasSpare: boolean): TrophyDefinition {
  return {
    id: 'wto_veteran_supply_trophy',
    iconStyle: 'big_chest',
    silverLions: 150_000,
    goldenEagles: 0,
    showChances: true,
    repeatable: true,
    instantOpening: false,
    numTotal: 0,
    prizes: [
      ...units.map((v): TrophyPrize => ({ kind: 'unit', unitName: v.name, parts: v.parts, weight: 4 })),
      { kind: 'gold', amount: 150, weight: 10 },
      { kind: 'warpoints', amount: 500_000, weight: 12 },
      { kind: 'warpoints', amount: 120_000, weight: 28 },
      ...(hasSpare ? [{ kind: 'item', itemName: 'item_universal_spare', count: 5, weight: 30 } as const] : []),
      ...boosterIds.slice(0, 4).map((itemName): TrophyPrize => ({ kind: 'item', itemName, count: 1, weight: 22 })),
    ],
  };
}

function buildDirectUnitTrophy(vehicle: CatalogueVehicle): TrophyDefinition {
  return {
    id: `wto_prize_unit_${vehicle.name}`,
    iconStyle: 'ammo_box',
    silverLions: 0,
    goldenEagles: DIRECT_UNIT_GOLD_BY_RANK[vehicle.rank] ?? 6090,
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
