/**
 * Classic trophies (`cln_get_price_ex` top-level `trophy{}` + `Common/trophy/<id>` prices)
 * and `cln_buy_trophy` rules (implementation notes; scripts/items/itemsClasses/itemTrophy.nut):
 * 1. Silver-Lion supply chests with native drop-chance display (`showChances:b=yes`, calculated
 *    by `calcTrophiesDropChance` at 0x1554dc0);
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

export type TrophyPrize =
  | { readonly kind: 'warpoints'; readonly amount: number; readonly weight: number }
  | { readonly kind: 'gold'; readonly amount: number; readonly weight: number }
  | { readonly kind: 'item'; readonly itemName: string; readonly count: number; readonly weight: number }
  | { readonly kind: 'unit'; readonly unitName: string; readonly parts: readonly string[]; readonly weight: number };

export interface TrophyDefinition {
  readonly id: string;
  readonly locId?: string;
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

const DIRECT_UNIT_GOLD_BY_RANK: Readonly<Record<number, number>> = {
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
    const trophies: TrophyDefinition[] = [];

    const boosterIds = classicItems
      .filter((item) => item.type === 'rateBooster' && item.expiresAt === undefined)
      .slice(0, 6)
      .map((item) => item.name);
    const hasUniversalSpare = classicItems.some((item) => item.name === 'item_universal_spare');

    const eventVehicles = vehicles.filter(
      (v) => v.event && !v.marketplaceItemdefId && !v.onlyShownWhenOwned && v.inTechTree,
    );
    const rareChestUnits = eventVehicles.slice(0, 4);

    // 1. Classic Silver-Lion Supply Chest (50,000 SL, repeatable, probability disclosure enabled)
    trophies.push({
      id: 'wto_silver_supply_trophy',
      iconStyle: 'small_wooden_box',
      silverLions: 50000,
      goldenEagles: 0,
      showChances: true,
      repeatable: true,
      instantOpening: false,
      numTotal: 0,
      prizes: [
        ...(rareChestUnits.map((v): TrophyPrize => ({ kind: 'unit', unitName: v.name, parts: v.parts, weight: 2 }))),
        { kind: 'warpoints', amount: 250000, weight: 8 },
        { kind: 'warpoints', amount: 75000, weight: 20 },
        { kind: 'warpoints', amount: 25000, weight: 35 },
        ...(hasUniversalSpare ? [{ kind: 'item', itemName: 'item_universal_spare', count: 3, weight: 25 } as const] : []),
        ...boosterIds.map((itemName): TrophyPrize => ({ kind: 'item', itemName, count: 1, weight: 20 })),
      ],
    });

    // 2. Classic Veteran Silver-Lion Supply Chest (150,000 SL, repeatable, higher rewards)
    trophies.push({
      id: 'wto_veteran_supply_trophy',
      iconStyle: 'big_chest',
      silverLions: 150000,
      goldenEagles: 0,
      showChances: true,
      repeatable: true,
      instantOpening: false,
      numTotal: 0,
      prizes: [
        ...(eventVehicles.slice(4, 10).map((v): TrophyPrize => ({ kind: 'unit', unitName: v.name, parts: v.parts, weight: 4 }))),
        { kind: 'gold', amount: 150, weight: 10 },
        { kind: 'warpoints', amount: 500000, weight: 12 },
        { kind: 'warpoints', amount: 120000, weight: 28 },
        ...(hasUniversalSpare ? [{ kind: 'item', itemName: 'item_universal_spare', count: 5, weight: 30 } as const] : []),
        ...boosterIds.slice(0, 4).map((itemName): TrophyPrize => ({ kind: 'item', itemName, count: 1, weight: 22 })),
      ],
    });

    // 3. Golden-Eagle Vehicle Prize-Pool Direct Purchase Trophies (one per event/special vehicle)
    for (const vehicle of eventVehicles) {
      const gold = DIRECT_UNIT_GOLD_BY_RANK[vehicle.rank] ?? 6090;
      trophies.push({
        id: `wto_prize_unit_${vehicle.name}`,
        iconStyle: 'ammo_box',
        silverLions: 0,
        goldenEagles: gold,
        showChances: false,
        repeatable: false,
        instantOpening: true,
        numTotal: 1,
        countryFlag: vehicle.country,
        prizes: [{ kind: 'unit', unitName: vehicle.name, parts: vehicle.parts, weight: 100 }],
      });
    }

    this.#trophies = trophies;
    for (const trophy of trophies) this.#byId.set(trophy.id, trophy);
  }

  all(): readonly TrophyDefinition[] {
    return this.#trophies;
  }

  byId(id: string): TrophyDefinition | undefined {
    return this.#byId.get(id);
  }

  /** Top-level `trophy{ ... }` definition block included in `cln_get_price_ex`. */
  definitionsBlk(): BlkBlock {
    return {
      name: 'trophy',
      params: [],
      blocks: this.#trophies.map(toTrophyDefinitionBlk),
    };
  }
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

  // Direct single-unit trophy: refuse duplicate purchase if the unit is already owned.
  if (trophy.prizes.length === 1 && trophy.prizes[0]!.kind === 'unit' && ownsVehicle(profile, trophy.prizes[0]!.unitName)) {
    return refused('NOT_AVAILABLE');
  }

  const price = { silverLions: trophy.silverLions, goldenEagles: trophy.goldenEagles };
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');

  // Filter out already-owned vehicles when rolling a multi-prize chest; fall back to full list if all non-unit.
  const eligible = trophy.prizes.filter((prize) => prize.kind !== 'unit' || !ownsVehicle(profile, prize.unitName));
  const pool = eligible.length > 0 ? eligible : trophy.prizes;
  const chosen = rollTrophyPrize(pool);

  pay(profile, price);
  const openSeq = incrementTrophyOpenCount(profile, trophy.id, 1);
  const nowSec = Math.floor(Date.now() / 1000);
  const logBody: BlkParam[] = [
    { name: 'id', value: { type: 'string', value: trophy.id } },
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

  appendUserLog(profile, { type: EULT_OPEN_TROPHY, timeSec: nowSec, bodyParams: logBody });
  return ACCEPTED;
}

function toTrophyDefinitionBlk(trophy: TrophyDefinition): BlkBlock {
  const params: BlkParam[] = [
    { name: 'iconStyle', value: { type: 'string', value: trophy.iconStyle } },
    { name: 'showChances', value: { type: 'bool', value: trophy.showChances } },
    { name: 'repeatable', value: { type: 'bool', value: trophy.repeatable } },
    { name: 'instantOpening', value: { type: 'bool', value: trophy.instantOpening } },
  ];
  if (trophy.numTotal > 0) params.push({ name: 'numTotal', value: { type: 'int', value: trophy.numTotal } });
  if (trophy.countryFlag) params.push({ name: 'showCountryFlag', value: { type: 'string', value: trophy.countryFlag } });
  if (trophy.prizes.length === 1 && trophy.prizes[0]!.kind === 'unit') {
    params.push({ name: 'showTypeInName', value: { type: 'bool', value: true } });
  }

  const prizeBlocks: BlkBlock[] = [];
  for (const prize of trophy.prizes) {
    // Repeat `i` entries proportionally for coarse weight or emit `weight` string + `prob` float
    // so calcTrophiesDropChance (0x95a510) and prizeChance.nut both display accurate weights.
    const weightTag = prize.weight >= 25 ? 'high' : prize.weight >= 10 ? 'medium' : 'low';
    const prizeParams: BlkParam[] = [
      { name: 'weight', value: { type: 'string', value: weightTag } },
    ];
    switch (prize.kind) {
      case 'warpoints':
        prizeParams.push({ name: 'warpoints', value: { type: 'int', value: prize.amount } });
        break;
      case 'gold':
        prizeParams.push({ name: 'gold', value: { type: 'int', value: prize.amount } });
        break;
      case 'item':
        prizeParams.push(
          { name: 'item', value: { type: 'string', value: prize.itemName } },
          { name: 'count', value: { type: 'int', value: prize.count } },
        );
        break;
      case 'unit':
        prizeParams.push({ name: 'unit', value: { type: 'string', value: prize.unitName } });
        break;
    }
    prizeBlocks.push({ name: 'i', params: prizeParams, blocks: [] });
  }

  return {
    name: trophy.id,
    params,
    blocks: [{ name: 'prizes', params: [], blocks: prizeBlocks }],
  };
}

function rollTrophyPrize(prizes: readonly TrophyPrize[]): TrophyPrize {
  const total = prizes.reduce((sum, p) => sum + p.weight, 0);
  let roll = Math.random() * total;
  for (const prize of prizes) {
    roll -= prize.weight;
    if (roll <= 0) return prize;
  }
  return prizes[prizes.length - 1]!;
}
