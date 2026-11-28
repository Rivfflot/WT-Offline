/**
 * Miscellaneous hangar char actions that mutate the player's profile and return the full
 * updated clientProfile:
 * - GameSaveData::onAsyncEconTransComplete (aces.exe 2.61.0.37 0xeb5f60, profile mask
 *   0x301800822fbf at 0xeb61c4) applies both job type 13 (char_send_blk, 0x2991f0) and job
 *   type 7 (shop_repair_all 0x29a370 / shop_repair_aircraft 0x29a610) as full profile updates.
 *
 * Covered actions:
 * - cln_set_dest_rp_unit_type    (scripts/shop/shop.nut:2353, job type 13)
 * - cln_unlock_crew              (scripts/crew/crewActions.nut:18, job type 13)
 * - cln_prepare_aircraft         (scripts/unit/unitActions.nut:147 job 13; 0x29a610 job 7)
 * - cln_repair_all               (shop_repair_all 0x29a370, job type 7)
 * - cln_repair_all_in_slots      (shop_repair_all 0x29a370, job type 7)
 *   The repair requests carry no price (0x29a370 sends country, 0x29a610 name and weapon): the
 *   repair costs what the client shows for it (repair/repair-rules.ts currentCost).
 * - cln_add_to_wish_list         (scripts/wishlist/wishlistManager.nut:39, job type 13)
 * - cln_remove_from_wish_list    (scripts/wishlist/wishlistManager.nut:48, job type 13)
 */
import { findBlock, type BlkBlock } from '@wto/blk';
import type { AccountStore } from '../../accounts/account-store.ts';
import { int64Field, removeParam } from '../../profile/blk-fields.ts';
import { clientProfile } from '../../profile/client-profile.ts';
import type { PlayerProfiles } from '../../profile/player-profiles.ts';
import { allCrews, crewOf, crewVehiclesOfCountry } from '../../profile/profile-crews.ts';
import { canAfford, pay } from '../../profile/profile-currency.ts';
import { applySetDestinationRpRule } from '../../profile/profile-dest-rp.ts';
import { ownsVehicle } from '../../profile/profile-hangar.ts';
import {
  addWishlistUnit,
  DEFAULT_WISHLIST_LIMITS,
  removeWishlistUnit,
  type WishlistLimits,
} from '../../profile/profile-wishlist.ts';
import { serverTimeNow, serverTimeToUnixSeconds } from '../../profile/server-time.ts';
import { clearVehicleDamage, isDamaged } from '../../profile/profile-vehicle-condition.ts';
import type { RepairRules } from '../../repair/repair-rules.ts';
import type { ResearchRules } from '../../research/research-rules.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../../research/rule-outcome.ts';
import type { TechTree } from '../../research/tech-tree.ts';
import type { CharActionContext, CharActionHandler } from '../char-action.ts';
import { withAccount } from './account-context.ts';
import {
  headerOrPayloadBool,
  headerOrPayloadInt,
  headerOrPayloadString,
} from './payload-params.ts';

export type ActionEntry = [string, CharActionHandler];

export interface HangarMiscActionDependencies {
  readonly profiles: PlayerProfiles;
  readonly accounts: AccountStore;
  readonly research: ResearchRules;
  readonly repair: RepairRules;
  readonly wishlistLimits?: WishlistLimits;
}

const HANGAR_BLOCK = 'hangar';
const ALL_COUNTRIES = 'all';
const WISHLIST_UNIT_TYPE = 'unit';

export function hangarMiscActionEntries(deps: HangarMiscActionDependencies): ActionEntry[] {
  const { profiles, accounts, research, repair } = deps;
  const { techTree } = research;
  const limits = deps.wishlistLimits ?? DEFAULT_WISHLIST_LIMITS;
  return [
    ['cln_set_dest_rp_unit_type', setDestRpUnitTypeAction(profiles, accounts, techTree)],
    ['cln_unlock_crew', unlockCrewAction(profiles, accounts)],
    ['cln_prepare_aircraft', prepareAircraftAction(profiles, accounts, repair)],
    ['cln_repair_all', repairVehiclesAction(profiles, accounts, techTree, repair, false)],
    ['cln_repair_all_in_slots', repairVehiclesAction(profiles, accounts, techTree, repair, true)],
    ['cln_add_to_wish_list', addToWishlistAction(profiles, accounts, techTree, limits)],
    ['cln_remove_from_wish_list', removeFromWishlistAction(profiles, accounts)],
  ];
}

function runProfileRule(
  context: CharActionContext,
  profiles: PlayerProfiles,
  accounts: AccountStore,
  rule: (profile: BlkBlock) => RuleOutcome,
) {
  return withAccount(context, accounts, (account) => {
    let outcome: RuleOutcome = refused('BAD_PARAMS');
    const updated = profiles.updateWhen(account.userId, (saved) => {
      outcome = rule(saved);
      return outcome.ok;
    });
    if (updated) return { kind: 'data', blk: clientProfile(updated, account) };
    return { kind: 'error', code: outcome.ok ? 'BAD_PARAMS' : outcome.refusal };
  });
}

function setDestRpUnitTypeAction(profiles: PlayerProfiles, accounts: AccountStore, techTree: TechTree): CharActionHandler {
  return (context) => {
    const country = headerOrPayloadString(context, 'country');
    const srcType = headerOrPayloadInt(context, 'srcType');
    const destType = headerOrPayloadInt(context, 'destType');
    if (!country || srcType === undefined || destType === undefined) return { kind: 'error', code: 'BAD_PARAMS' };
    return runProfileRule(context, profiles, accounts, (saved) =>
      applySetDestinationRpRule(saved, techTree, country, srcType, destType));
  };
}

function unlockCrewAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return (context) => {
    const crewId = headerOrPayloadInt(context, 'crew');
    const byGold = headerOrPayloadBool(context, 'gold') ?? false;
    const cost = headerOrPayloadInt(context, 'cost') ?? 0;
    const costGold = headerOrPayloadInt(context, 'costGold') ?? 0;
    if (crewId === undefined || crewId < 0 || cost < 0 || costGold < 0) return { kind: 'error', code: 'BAD_PARAMS' };

    return runProfileRule(context, profiles, accounts, (saved) => {
      const crew = crewOf(saved, crewId);
      if (!crew) return refused('BAD_PARAMS');
      const nowSec = BigInt(serverTimeToUnixSeconds(serverTimeNow()));
      const lockedTill = int64Field(crew, 'lockedTill', 0n);
      if (lockedTill > nowSec) {
        const price = { silverLions: byGold ? 0 : cost, goldenEagles: byGold ? costGold : 0 };
        if (!canAfford(saved, price)) return refused('NOT_ENOUGH_MONEY');
        pay(saved, price);
      }
      // Crew lock state in profile.blk (aces.exe 0x8fa632, 0x93ae07..0x93ae1b): lockedTill:i64, lockedRoomId:i64.
      removeParam(crew, 'lockedTill');
      removeParam(crew, 'lockedRoomId');
      return ACCEPTED;
    });
  };
}

function prepareAircraftAction(profiles: PlayerProfiles, accounts: AccountStore, repair: RepairRules): CharActionHandler {
  return (context) => {
    const unit = headerOrPayloadString(context, 'name') ?? headerOrPayloadString(context, 'aircraft');
    if (!unit) return { kind: 'error', code: 'BAD_PARAMS' };

    return runProfileRule(context, profiles, accounts, (saved) => {
      if (!ownsVehicle(saved, unit)) return refused('NOT_AVAILABLE');
      if (!isDamaged(saved, unit)) return ACCEPTED;
      const price = { silverLions: repair.currentCost(saved, unit), goldenEagles: 0 };
      if (!canAfford(saved, price)) return refused('NOT_ENOUGH_MONEY');
      pay(saved, price);
      clearVehicleDamage(saved, unit);
      return ACCEPTED;
    });
  };
}

function repairVehiclesAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  techTree: TechTree,
  repair: RepairRules,
  inSlotsOnly: boolean,
): CharActionHandler {
  return (context) => {
    const rawCountry = headerOrPayloadString(context, 'country');
    const country = rawCountry && rawCountry.length > 0 ? rawCountry : ALL_COUNTRIES;
    if (country !== ALL_COUNTRIES && !techTree.hasCountry(country)) return { kind: 'error', code: 'BAD_PARAMS' };

    return runProfileRule(context, profiles, accounts, (saved) => {
      const hangar = findBlock(saved, HANGAR_BLOCK);
      if (!hangar) return ACCEPTED;
      const targets = [...collectRepairTargetUnits(saved, hangar, techTree, country, inSlotsOnly)].filter((unit) => isDamaged(saved, unit));
      const price = { silverLions: targets.reduce((sum, unit) => sum + repair.currentCost(saved, unit), 0), goldenEagles: 0 };
      if (!canAfford(saved, price)) return refused('NOT_ENOUGH_MONEY');
      pay(saved, price);
      for (const unit of targets) clearVehicleDamage(saved, unit);
      return ACCEPTED;
    });
  };
}

function collectRepairTargetUnits(
  profile: BlkBlock,
  hangar: BlkBlock,
  techTree: TechTree,
  country: string,
  inSlotsOnly: boolean,
): Set<string> {
  if (inSlotsOnly) {
    if (country !== ALL_COUNTRIES) return new Set(crewVehiclesOfCountry(profile, country));
    const slotted = new Set<string>();
    for (const crew of allCrews(profile)) {
      const current = findBlock(crew, 'aircrafts')?.params.find((param) => param.name === 'current')?.value;
      if (current?.type === 'string' && current.value.length > 0) slotted.add(current.value);
    }
    return slotted;
  }
  if (country === ALL_COUNTRIES) return new Set(hangar.blocks.map((entry) => entry.name));
  return new Set(
    hangar.blocks
      .filter((entry) => techTree.vehicle(entry.name)?.country === country)
      .map((entry) => entry.name),
  );
}

function addToWishlistAction(
  profiles: PlayerProfiles,
  accounts: AccountStore,
  techTree: TechTree,
  limits: WishlistLimits,
): CharActionHandler {
  return (context) => {
    const itemType = headerOrPayloadString(context, 'type') ?? WISHLIST_UNIT_TYPE;
    const unit = headerOrPayloadString(context, 'unit');
    const comment = headerOrPayloadString(context, 'comment') ?? '';
    if (itemType !== WISHLIST_UNIT_TYPE || !unit) return { kind: 'error', code: 'BAD_PARAMS' };
    const nowSec = serverTimeToUnixSeconds(serverTimeNow());
    return runProfileRule(context, profiles, accounts, (saved) =>
      addWishlistUnit(saved, techTree, unit, comment, nowSec, limits));
  };
}

function removeFromWishlistAction(profiles: PlayerProfiles, accounts: AccountStore): CharActionHandler {
  return (context) => {
    const itemType = headerOrPayloadString(context, 'type') ?? WISHLIST_UNIT_TYPE;
    const unit = headerOrPayloadString(context, 'unit');
    if (itemType !== WISHLIST_UNIT_TYPE || !unit) return { kind: 'error', code: 'BAD_PARAMS' };
    return runProfileRule(context, profiles, accounts, (saved) => removeWishlistUnit(saved, unit));
  };
}
