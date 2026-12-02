/**
 * Modifications and weapon records required by unowned battle support units (nuclear carriers in
 * `gameplay.blk` `missionSupportPlane` and strike UCAVs `ucav_*_killstreak` in `wpcost.blk`).
 *
 * The respawn screen lists a preset only when both `shop_is_weapon_available` (aces.exe 2.61.0.37
 * 0x17a38a0 -> 0x912d20 -> 0x90f2c0 / 0x9662f0) and `shop_is_weapon_purchased` (0x15562f0 ->
 * 0x913570) pass: every `reqModification` must exist in `profile.modifications{}`, and both the
 * preset and every `isWeaponForCustomSlot` container in its `sum_weapons` must exist in
 * `profile.weapons{}`. Because the player does not own these killstreak units in `hangar{}`,
 * the local server keeps their required modification and weapon records in every profile.
 */
import { ensureBlock, findBlock, type BlkBlock } from '@wto/blk';
import type { BattleSpawnRulesData } from '../game-data/datasets/battle-spawn-rules.ts';
import { allModificationBlocks, appendModificationEntry, recordName } from '../profile/profile-modifications.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';

export interface SupportPlaneModification {
  readonly vehicle: string;
  readonly modification: string;
}

export interface SupportPlaneWeapon {
  readonly vehicle: string;
  readonly weapon: string;
  readonly count: number;
}

export interface SupportUnitEquipmentGrants {
  readonly modifications: readonly SupportPlaneModification[];
  readonly weapons: readonly SupportPlaneWeapon[];
}

export function supportPlaneModifications(
  rules: Pick<
    BattleSpawnRulesData,
    'supportPlanes' | 'strikeUcavs' | 'nuclearEscalationTacticalCarriers' | 'nuclearEscalationStrategicBombers'
  >,
  catalogue: EquipmentCatalogue,
): SupportUnitEquipmentGrants {
  const seenMods = new Set<string>();
  const seenWeapons = new Set<string>();
  const modifications: SupportPlaneModification[] = [];
  const weapons: SupportPlaneWeapon[] = [];

  const addMod = (vehicle: string, modification: string): void => {
    const key = `${vehicle}/${modification}`;
    if (seenMods.has(key)) return;
    seenMods.add(key);
    modifications.push({ vehicle, modification });
  };

  const addWeapon = (vehicle: string, weapon: string, count: number): void => {
    const key = `${vehicle}/${weapon}`;
    if (seenWeapons.has(key)) return;
    seenWeapons.add(key);
    weapons.push({ vehicle, weapon, count: Math.max(1, count) });
  };

  const grantWeaponPreset = (unitName: string, weapon: string): void => {
    const facts = catalogue.weapon(unitName, weapon);
    addWeapon(unitName, weapon, facts?.maxCount ?? 1);
    for (const modification of facts?.requires ?? []) addMod(unitName, modification);
    for (const container of facts?.sumWeapons ?? []) {
      const containerFacts = catalogue.weapon(unitName, container);
      addWeapon(unitName, container, containerFacts?.maxCount ?? 1);
      for (const modification of containerFacts?.requires ?? []) addMod(unitName, modification);
    }
  };

  for (const presets of Object.values(rules.supportPlanes)) {
    for (const preset of presets) {
      for (const { unitName, weapon } of Object.values(preset.units)) {
        grantWeaponPreset(unitName, weapon);
      }
    }
  }

  for (const carrier of [
    ...rules.nuclearEscalationTacticalCarriers,
    ...rules.nuclearEscalationStrategicBombers,
  ]) {
    for (const weapon of carrier.weapons) {
      grantWeaponPreset(carrier.unitName, weapon.name);
    }
  }

  for (const ucav of rules.strikeUcavs) {
    const vehicle = catalogue.vehicle(ucav.unitName);
    if (!vehicle) continue;
    for (const weapon of vehicle.weapons) {
      addWeapon(ucav.unitName, weapon.name, weapon.maxCount);
      for (const modification of weapon.requires) addMod(ucav.unitName, modification);
    }
  }

  return { modifications, weapons };
}

export function grantSupportPlaneModifications(profile: BlkBlock, grants: SupportUnitEquipmentGrants): void {
  if (grants.modifications.length > 0) {
    const existing = new Set<string>();
    for (const chunk of allModificationBlocks(profile)) {
      for (const entry of chunk.blocks) existing.add(entry.name);
    }
    for (const { vehicle, modification } of grants.modifications) {
      const key = recordName(vehicle, modification);
      if (existing.has(key)) continue;
      appendModificationEntry(profile, { name: key, params: [{ name: 'count', value: { type: 'int64', value: 1n } }], blocks: [] });
      existing.add(key);
    }
  }

  if (grants.weapons.length > 0) {
    let weaponsBlock = findBlock(profile, 'weapons');
    const existing = new Set((weaponsBlock?.blocks ?? []).map((entry) => entry.name));
    for (const { vehicle, weapon, count } of grants.weapons) {
      const key = `${vehicle}_${weapon}`;
      if (existing.has(key)) continue;
      weaponsBlock ??= ensureBlock(profile, 'weapons');
      weaponsBlock.blocks.push({ name: key, params: [{ name: 'count', value: { type: 'int64', value: BigInt(count) } }], blocks: [] });
      existing.add(key);
    }
  }
}
