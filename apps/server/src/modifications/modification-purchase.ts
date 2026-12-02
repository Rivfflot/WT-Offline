/**
 * Buying and switching modifications:
 *
 *   cln_buy_modification      one modification, ammunition or expendable; with open:b=yes a
 *                             researchable one is bought outright for golden eagles
 *   cln_buy_all_modification  everything the vehicle can buy now (forceOpen: also outright)
 *   cln_enable_modifications  switch bought modifications on or off
 *
 * Prices: silver lions and golden eagles from wpcost.blk times the amount; the outright price is
 * max(1, openCostGold * (reqExp - points so far) / reqExp), points capped at reqExp, rounded
 * down (aces.exe 0xec0910). A plain modification is bought once and comes mounted; counted ones
 * (maxCount above 1) add to the amount up to maxCount.
 */
import type { BlkBlock } from '@wto/blk';
import type { ModificationFacts } from '../game-data/datasets/vehicle-equipment.ts';
import { canAfford, pay, type Price } from '../profile/profile-currency.ts';
import { ownsVehicle } from '../profile/profile-hangar.ts';
import { modificationRecord, writeModificationRecord } from '../profile/profile-modifications.ts';
import { moduleResearchPoints, removeModuleResearch } from '../profile/profile-module-research.ts';
import { moduleResearchTarget, setModuleResearchTarget } from '../profile/profile-vehicle-state.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import { isCounted, isResearchable, type EquipmentCatalogue } from './equipment-catalogue.ts';
import { currentModuleStatus } from './module-state.ts';
import { ModuleStatus, vehicleModuleState } from './module-status.ts';

export interface ModificationOrder {
  readonly vehicle: string;
  readonly modification: string;
  /** Bought outright for golden eagles instead of after research. */
  readonly outright: boolean;
  readonly amount: number;
  readonly offered: Price;
}

export function buyModification(profile: BlkBlock, catalogue: EquipmentCatalogue, order: ModificationOrder): RuleOutcome {
  const modification = catalogue.modification(order.vehicle, order.modification);
  if (!modification || !ownsVehicle(profile, order.vehicle) || order.amount < 1) return refused('BAD_PARAMS');
  const purchase = order.outright ? outrightPurchase(profile, order.vehicle, modification, catalogue)
    : regularPurchase(profile, order.vehicle, modification, catalogue, order.amount);
  if (!purchase) return refused('NOT_AVAILABLE');
  if (purchase.price.silverLions !== order.offered.silverLions || purchase.price.goldenEagles !== order.offered.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, purchase.price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, purchase.price);
  addToRecord(profile, catalogue, order.vehicle, modification, purchase);
  return ACCEPTED;
}

export function buyAllModifications(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicle: string, outright: boolean, offered: Price): RuleOutcome {
  const equipment = catalogue.vehicle(vehicle);
  if (!equipment || !ownsVehicle(profile, vehicle)) return refused('BAD_PARAMS');
  const { statuses } = vehicleModuleState(profile, equipment);
  const purchases = equipment.modifications.flatMap((modification) => {
    const purchase = buyAllEntry(profile, vehicle, modification, statuses.get(modification.name), outright);
    return purchase ? [{ modification, purchase }] : [];
  });
  const price = purchases.reduce<Price>((sum, { purchase }) => ({
    silverLions: sum.silverLions + purchase.price.silverLions,
    goldenEagles: sum.goldenEagles + purchase.price.goldenEagles,
  }), { silverLions: 0, goldenEagles: 0 });
  if (purchases.length === 0) return refused('NOT_AVAILABLE');
  if (price.silverLions !== offered.silverLions || price.goldenEagles !== offered.goldenEagles) return refused('PRICE_CHANGED');
  if (!canAfford(profile, price)) return refused('NOT_ENOUGH_MONEY');
  pay(profile, price);
  for (const { modification, purchase } of purchases) addToRecord(profile, catalogue, vehicle, modification, purchase);
  return ACCEPTED;
}

/** Switches are applied to bought modifications only; enabling an exclusive-group mod unmounts peers. */
export function enableModifications(
  profile: BlkBlock,
  catalogue: EquipmentCatalogue,
  switches: readonly { vehicle: string; modification: string; enabled: boolean }[],
): RuleOutcome {
  for (const { vehicle, modification, enabled } of switches) {
    const record = modificationRecord(profile, vehicle, modification);
    if (!record) continue;
    if (record.enabled !== enabled) writeModificationRecord(profile, vehicle, modification, { ...record, enabled });
    const facts = catalogue.modification(vehicle, modification);
    if (enabled && facts) disableExclusiveGroupPeers(profile, catalogue, vehicle, facts);
  }
  return ACCEPTED;
}

/** The outright price (aces.exe 0xec0910). */
export function outrightPrice(profile: BlkBlock, vehicle: string, modification: ModificationFacts): number {
  const required = modification.researchPoints;
  if (required <= 0 || modification.openGoldenEagles <= 0) return modification.openGoldenEagles;
  const earned = Math.min(moduleResearchPoints(profile, vehicle, modification.name), required);
  return Math.max(1, Math.floor(modification.openGoldenEagles * (required - earned) / required));
}

interface Purchase {
  readonly price: Price;
  readonly amount: number;
}

function regularPurchase(profile: BlkBlock, vehicle: string, modification: ModificationFacts, catalogue: EquipmentCatalogue, amount: number): Purchase | undefined {
  const record = modificationRecord(profile, vehicle, modification.name);
  if (record) {
    if (!isCounted(modification) || record.count + amount > modification.maxCount) return undefined;
  }
  else if (currentModuleStatus(profile, catalogue, vehicle, modification.name) !== ModuleStatus.CAN_BUY) return undefined;
  if (!isCounted(modification) && amount !== 1) return undefined;
  if (isCounted(modification) && amount > modification.maxCount) return undefined;
  return { price: { silverLions: modification.silverLions * amount, goldenEagles: modification.goldenEagles * amount }, amount };
}

function outrightPurchase(profile: BlkBlock, vehicle: string, modification: ModificationFacts, catalogue: EquipmentCatalogue): Purchase | undefined {
  if (!isResearchable(modification) || modification.openGoldenEagles <= 0) return undefined;
  const status = currentModuleStatus(profile, catalogue, vehicle, modification.name);
  if (status !== ModuleStatus.CAN_RESEARCH && status !== ModuleStatus.CAN_BUY) return undefined;
  return { price: { silverLions: 0, goldenEagles: outrightPrice(profile, vehicle, modification) }, amount: 1 };
}

/**
 * One entry of "buy all", as the client sums it (scripts weaponry/itemInfo.nut getAllModsCost):
 * skip what is at its maximum; with forceOpen every modification starts at its outright price
 * (whatever its status); a buyable or researched one (canBuyMod || isModStatusResearched) with a
 * non-zero price takes its own price instead, and is skipped altogether when counted or priced in
 * golden eagles.
 */
function buyAllEntry(
  profile: BlkBlock,
  vehicle: string,
  modification: ModificationFacts,
  status: ModuleStatus | undefined,
  outright: boolean,
): Purchase | undefined {
  const record = modificationRecord(profile, vehicle, modification.name);
  const maxAmount = Math.max(1, modification.maxCount);
  if ((record?.count ?? 0) >= maxAmount) return undefined;
  let purchase: Purchase | undefined;
  const openPrice = outright && isResearchable(modification) ? outrightPrice(profile, vehicle, modification) : 0;
  if (openPrice > 0) purchase = { price: { silverLions: 0, goldenEagles: openPrice }, amount: 1 };
  const buyable = record !== undefined || status === ModuleStatus.CAN_BUY || status === ModuleStatus.RESEARCHED;
  if (buyable && (modification.silverLions > 0 || modification.goldenEagles > 0)) {
    if (isCounted(modification) || modification.goldenEagles > 0) return undefined;
    purchase = { price: { silverLions: modification.silverLions, goldenEagles: 0 }, amount: 1 };
  }
  return purchase;
}

function addToRecord(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicle: string, modification: ModificationFacts, purchase: Purchase): void {
  const record = modificationRecord(profile, vehicle, modification.name);
  const enabled = record?.enabled ?? modification.defaultEnabled;
  writeModificationRecord(profile, vehicle, modification.name, {
    silverLionsSpent: (record?.silverLionsSpent ?? 0) + purchase.price.silverLions,
    goldenEaglesSpent: (record?.goldenEaglesSpent ?? 0) + purchase.price.goldenEagles,
    enabled,
    count: (record?.count ?? 0) + purchase.amount,
  });
  if (enabled) disableExclusiveGroupPeers(profile, catalogue, vehicle, modification);
  removeModuleResearch(profile, vehicle, modification.name);
  if (moduleResearchTarget(profile, vehicle) === modification.name) setModuleResearchTarget(profile, vehicle, '');
}

function disableExclusiveGroupPeers(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicle: string, active: ModificationFacts): void {
  if (!active.exclusiveGroup) return;
  for (const peer of catalogue.vehicle(vehicle)?.modifications ?? []) {
    if (peer.name === active.name || peer.exclusiveGroup !== active.exclusiveGroup) continue;
    const peerRecord = modificationRecord(profile, vehicle, peer.name);
    if (peerRecord?.enabled) writeModificationRecord(profile, vehicle, peer.name, { ...peerRecord, enabled: false });
  }
}
