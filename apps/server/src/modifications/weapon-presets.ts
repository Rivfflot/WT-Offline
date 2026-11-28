/**
 * Saving, renaming and deleting custom secondary weapon presets (`cln_save_weapon_presets`,
 * scripts/unit/unitWeaponryCustomPresets.nut `savePresetInProfile`; implementation notes).
 *
 * Sent via `charSendBlk` (job type 13 -> full profile update). Request payload:
 *   <vehicle>{ <presetId>{ name:t="..." Weapon{ preset:t="..." slot:i=... } ... } }
 * - Add / copy / edit / rename: `<presetId>` (`custom0`, `custom1`, ...) carries `name:t` and
 *   zero or more `Weapon{ preset:t, slot:i }` (or infantry `soldier{ index:i, weapon{...} }`)
 *   blocks -> upserts that single preset under `weaponPresets/<vehicle>`.
 * - Delete (`deleteCustomPreset`): `<presetId>{}` is an empty block -> removes that preset.
 */
import { findParam, type BlkBlock } from '@wto/blk';
import { ownsVehicle } from '../profile/profile-hangar.ts';
import {
  clearVehicleWeaponPresets,
  deleteVehicleWeaponPreset,
  upsertVehicleWeaponPreset,
  vehicleWeaponPresets,
} from '../profile/profile-weapon-presets.ts';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { EquipmentCatalogue } from './equipment-catalogue.ts';

/** Client limit (`scripts/weaponry/weaponryPresets.nut` line 7 `MAX_PRESETS_NUM = 20`). */
export const MAX_CUSTOM_PRESETS = 20;

const CUSTOM_PRESET_ID = /^custom\d+$/;

export function saveWeaponPresets(profile: BlkBlock, catalogue: EquipmentCatalogue, request: BlkBlock): RuleOutcome {
  if (request.params.length > 0 || request.blocks.length === 0) return refused('BAD_PARAMS');
  for (const vehicleBlock of request.blocks) {
    const check = validateVehiclePresets(profile, catalogue, vehicleBlock);
    if (!check.ok) return check;
  }
  for (const vehicleBlock of request.blocks) applyVehiclePresets(profile, vehicleBlock);
  return ACCEPTED;
}

function validateVehiclePresets(profile: BlkBlock, catalogue: EquipmentCatalogue, vehicleBlock: BlkBlock): RuleOutcome {
  if (!vehicleBlock.name || vehicleBlock.params.length > 0 || !catalogue.vehicle(vehicleBlock.name)) {
    return refused('BAD_PARAMS');
  }
  if (!ownsVehicle(profile, vehicleBlock.name) || !catalogue.weapon(vehicleBlock.name, 'custom_presets')) {
    return refused('NOT_AVAILABLE');
  }
  const projected = new Set(vehicleWeaponPresets(profile, vehicleBlock.name).map((preset) => preset.name));
  if (vehicleBlock.blocks.length === 0) return ACCEPTED;
  for (const presetBlock of vehicleBlock.blocks) {
    if (!CUSTOM_PRESET_ID.test(presetBlock.name)) return refused('BAD_PARAMS');
    if (isEmptyBlock(presetBlock)) {
      projected.delete(presetBlock.name);
      continue;
    }
    if (!isValidPresetPayload(presetBlock)) return refused('BAD_PARAMS');
    projected.add(presetBlock.name);
  }
  return projected.size <= MAX_CUSTOM_PRESETS ? ACCEPTED : refused('NOT_AVAILABLE');
}

function applyVehiclePresets(profile: BlkBlock, vehicleBlock: BlkBlock): void {
  if (vehicleBlock.blocks.length === 0) {
    clearVehicleWeaponPresets(profile, vehicleBlock.name);
    return;
  }
  for (const presetBlock of vehicleBlock.blocks) {
    if (isEmptyBlock(presetBlock)) deleteVehicleWeaponPreset(profile, vehicleBlock.name, presetBlock.name);
    else upsertVehicleWeaponPreset(profile, vehicleBlock.name, presetBlock);
  }
}

function isEmptyBlock(block: BlkBlock): boolean {
  return block.params.length === 0 && block.blocks.length === 0;
}

function isValidPresetPayload(preset: BlkBlock): boolean {
  if (preset.params.length !== 1 || findParam(preset, 'name')?.value.type !== 'string') return false;
  return preset.blocks.every((sub) => isValidWeaponSlot(sub) || isValidInfantrySoldier(sub));
}

function isValidWeaponSlot(block: BlkBlock): boolean {
  return block.name === 'Weapon'
    && block.blocks.length === 0
    && block.params.length === 2
    && findParam(block, 'preset')?.value.type === 'string'
    && findParam(block, 'slot')?.value.type === 'int';
}

function isValidInfantrySoldier(block: BlkBlock): boolean {
  if (block.name !== 'soldier' || block.params.length !== 1 || findParam(block, 'index')?.value.type !== 'int') return false;
  return block.blocks.every((weapon) =>
    weapon.name === 'weapon'
    && weapon.blocks.length === 0
    && weapon.params.length === 2
    && findParam(weapon, 'slot')?.value.type === 'int'
    && findParam(weapon, 'preset')?.value.type === 'string');
}
