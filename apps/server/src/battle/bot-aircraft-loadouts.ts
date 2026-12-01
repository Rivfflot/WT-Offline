/** Choose a stock combat preset when the native default carries no suitable armament. */
import type { FlightModelPreset, FlightModelPresets } from '../game-data/datasets/flight-model-presets.ts';
import type { CatalogueVehicle } from '../game-data/datasets/vehicle-catalogue.ts';
import type { EquipmentCatalogue } from '../modifications/equipment-catalogue.ts';
import { vehicleTypeOfClass } from '../research/vehicle-types.ts';

const AIR_WEAPONS = new Set(['aam', 'additional gun', 'cannon', 'machine gun']);
const STRIKE_WEAPONS = new Set(['bombs', 'guided bombs', 'rockets', 'atgm', 'torpedoes']);

export interface BotAircraftLoadout {
  readonly preset: string;
  readonly modifications: readonly string[];
}

export function selectBotAircraftLoadouts(
  vehicles: readonly CatalogueVehicle[], models: FlightModelPresets, equipment: EquipmentCatalogue,
): ReadonlyMap<string, BotAircraftLoadout> {
  const result = new Map<string, BotAircraftLoadout>();
  for (const vehicle of vehicles) {
    if (vehicleTypeOfClass(vehicle.unitClass) !== 'Aircraft') continue;
    const presets = models[vehicle.name.toLowerCase()]?.filter((preset) => !preset.auxiliary);
    if (!presets?.length) continue;
    const loadout = chooseLoadout(vehicle, presets, equipment);
    if (loadout !== undefined) result.set(vehicle.name, loadout);
  }
  return result;
}

function chooseLoadout(
  vehicle: CatalogueVehicle, presets: readonly FlightModelPreset[], equipment: EquipmentCatalogue,
): BotAircraftLoadout | undefined {
  const priorities = vehicle.unitClass === 'exp_fighter' ? [AIR_WEAPONS] : [STRIKE_WEAPONS, AIR_WEAPONS];
  const stockDefault = presets[0];
  if (!stockDefault || priorities.some((group) => carriesWeapons(stockDefault, group))) return undefined;

  for (const group of priorities) {
    const candidates = presets.filter((preset) => carriesWeapons(preset, group)).map((preset) => ({
      preset: preset.name,
      modifications: requiredModifications(vehicle.name, preset, equipment),
    }));
    if (candidates.length > 0) {
      return candidates.find((candidate) => candidate.modifications.length === 0) ?? candidates[0];
    }
  }
  return undefined;
}

function carriesWeapons(preset: FlightModelPreset, group: ReadonlySet<string>): boolean {
  return preset.triggers.some((trigger) => group.has(trigger));
}

function requiredModifications(
  vehicle: string, preset: FlightModelPreset, equipment: EquipmentCatalogue,
): string[] {
  const requirements = new Set([...preset.requires, ...(equipment.weapon(vehicle, preset.name)?.requires ?? [])]);
  for (const name of requirements) {
    for (const prerequisite of equipment.modification(vehicle, name)?.requires ?? []) {
      requirements.add(prerequisite);
    }
  }
  return [...requirements];
}
