import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { encodeBlk, findBlock, type BlkBlock } from '@wto/blk';
import { AccountStore } from '../../accounts/account-store.ts';
import { ClanStore } from '../../clans/clan-store.ts';
import { CloudSettingsStore } from '../../cloud-settings/cloud-settings-store.ts';
import { DatasetCache } from '../../game-data/datasets/dataset-cache.ts';
import { crewSlotPrices } from '../../game-data/datasets/rank-settings.ts';
import { vehicleCatalogue } from '../../game-data/datasets/vehicle-catalogue.ts';
import { GameFiles } from '../../game-data/game-files.ts';
import { intField } from '../../profile/blk-fields.ts';
import { addCrew, allCrews, crewOf, emptyCrewSlot, putVehicleInCrew, trainCrewFor } from '../../profile/profile-crews.ts';
import { addOwnedVehicle } from '../../profile/profile-hangar.ts';
import { ownsModification, writeModificationRecord } from '../../profile/profile-modifications.ts';
import { addUnlock, earnedUnlocks } from '../../profile/profile-unlocks.ts';
import { weaponRecord, writeWeaponRecord } from '../../profile/profile-weapons.ts';
import { setUpProfiles, type ProfileServices } from '../../profiles-setup.ts';
import { loadTuning } from '../../tuning/tuning.ts';
import type { SaveLocation } from '../save-editor.ts';
import { loadSaveLabels, localizeVehicleName } from '../save-labels.ts';
import { readBackupBlk } from './backup-blk.ts';

const TYPES = {
  'global.blk': 'GBT_GENERAL_SETTINGS',
  'machine.blk': 'GBT_GENERAL_MACHINE_SETTINGS',
  'storage.blk': 'GBT_GENERAL_STORAGE',
} as const;
type BackupName = keyof typeof TYPES;

const SURVIVAL = /^(tank_tool_kit|tank_extinguisher|tank_crew_replacement|tank_laser_rangefinder|tank_night_vision|tank_thermal_vision)$/;
const TALISMAN = 'premExpMul';
const CREW_BLOCK_NAME = /^c(\d+)$/;
const FIRST_CHOSEN_UNIT_TYPES = [
  'chosen_unit_type_tank',
  'chosen_unit_type_air',
  'chosen_unit_type_ship',
  'chosen_unit_type_ship_without_boat',
  'chosen_unit_type_helicopter',
] as const;

export interface OfficialImportOptions {
  readonly importSettings: boolean;
  readonly unlockVehicles: boolean;
  readonly equipment: 'full' | 'basic' | 'stock';
}

interface OfficialFile {
  readonly name: BackupName;
  readonly version: number;
  readonly container: BlkBlock;
  readonly content: BlkBlock;
}

interface PresetUnit {
  readonly onlineCrewId: number;
  readonly vehicle: string;
}

interface ParsedPreset {
  readonly country: string;
  readonly title: string;
  readonly gameModeId: string;
  readonly selected: boolean;
  readonly selectedOnlineCrewId: number;
  readonly slotCrewOrder: readonly number[];
  readonly units: readonly PresetUnit[];
}

interface CountryCrewMapping {
  readonly onlineToOffline: ReadonlyMap<number, number>;
  readonly offlineCrewIds: readonly number[];
}

export function previewOfficialBackup(location: SaveLocation, paths: readonly string[]) {
  return prepare(location, paths).preview;
}

export function importOfficialBackup(
  location: SaveLocation,
  userId: string,
  paths: readonly string[],
  options: OfficialImportOptions,
  offlineClientCacheFolders: readonly string[] = [],
) {
  const dataFolder = location.dataFolder;
  const accounts = new AccountStore(dataFolder);
  if (!accounts.byUserId(userId)) throw new Error('Unknown account for online data import.');
  const { files, presets, presetVehicles, known, gameFiles, datasets, preview } = prepare(location, paths);

  const crewMappings = new Map<string, CountryCrewMapping>();
  const needsProfile = (options.unlockVehicles && presetVehicles.length > 0)
    || (options.importSettings && presets.length > 0);

  if (needsProfile) {
    const tuning = loadTuning(dataFolder, () => {});
    const clans = new ClanStore(dataFolder, tuning.clans);
    const services = setUpProfiles(dataFolder, gameFiles, datasets, tuning, { accounts, clans });
    const availableSlots = datasets.load(crewSlotPrices).length;
    services.profiles.update(userId, (profile) => {
      if (options.unlockVehicles && presetVehicles.length > 0) {
        applyVehicles(profile, services, presetVehicles, presets, availableSlots, options.equipment, crewMappings);
      } else {
        buildExistingCrewMappings(profile, services, presets, crewMappings);
      }
      if (options.importSettings && presets.length > 0) {
        // Mark first-choice onboarding complete so `newbieInitSlotbarPresets` never wipes imported presets.
        markFirstChoiceComplete(profile, services, presets);
      }
    });
  }

  if (options.importSettings) {
    const global = files.find(({ name }) => name === 'global.blk');
    if (global) {
      remapGlobalAccountSettings(global.content, userId, crewMappings, known);
    }

    const store = new CloudSettingsStore(dataFolder);
    const existing = store.buildMetaBlk(userId);
    for (const file of files) {
      const blkType = TYPES[file.name];
      const localCachedVersion = offlineClientCacheFolders.reduce(
        (highest, folder) => Math.max(highest, readCachedLocalVersion(folder, file.name)),
        0,
      );
      const version = Math.max(file.version, intField(findBlock(existing, blkType), 'version'), localCachedVersion) + 1;
      if (version > 0x7fffffff) throw new Error('Imported settings version exceeds the supported range.');
      const contentHash = createHash('md5').update(encodeBlk({ ...file.content, name: '' })).digest('hex');
      if (!store.saveUpload(userId, { blkType, version, contentHash, container: file.container })) {
        throw new Error('Could not store the imported settings.');
      }
      for (const folder of offlineClientCacheFolders) {
        clearCachedLocalFile(folder, file.name);
      }
    }
  }
  return preview;
}

function prepare(location: SaveLocation, paths: readonly string[]) {
  const files = paths.map(readFile);
  if (files.length === 0 || new Set(files.map(({ name }) => name)).size !== files.length) {
    throw new Error('Select at most one file for each settings category.');
  }
  const gameFiles = new GameFiles(location.gameFolder);
  const datasets = new DatasetCache(location.dataFolder, gameFiles, () => {});
  const catalogue = datasets.load(vehicleCatalogue);
  const known = new Set(catalogue.map(({ name }) => name));
  const global = files.find(({ name }) => name === 'global.blk');
  const presets: ParsedPreset[] = global ? readPresets(global.content) : [];
  const presetReferenced = new Set(presets.flatMap((entry) => entry.units.map(({ vehicle }) => vehicle)));

  const presetVehicles = [...presetReferenced].filter((name) => known.has(name)).sort();
  const omitted = [...presetReferenced].filter((name) => !known.has(name)).sort();
  const labels = loadSaveLabels(location.dataFolder, location.gameFolder);
  const vehicleNames = Object.fromEntries(
    [...presetReferenced].map((name) => [name, localizeVehicleName(name, labels)]),
  );
  return {
    files, presets, presetVehicles, known, gameFiles, datasets,
    preview: {
      files: files.map(({ name, version }) => ({ name, version })),
      presets: presets.map(({ country, title, units }) => ({ country, title, vehicles: units.map(({ vehicle }) => vehicle) })),
      vehicles: presetVehicles,
      vehicleNames,
      omitted,
    },
  };
}

function readFile(path: string): OfficialFile {
  const name = basename(path).toLowerCase();
  if (!Object.hasOwn(TYPES, name)) throw new Error('Unexpected online settings file: ' + name);
  const file = lstatSync(path);
  if (!file.isFile() || file.size > 32 * 1024 * 1024) throw new Error('Invalid settings file: ' + name);
  const container = readBackupBlk(readFileSync(path));
  const content = findBlock(container, 'content');
  const version = intField(container, 'version', -1);
  if (!content || !Number.isInteger(version) || version < 0) throw new Error('Expected a versioned settings container: ' + name);
  return { name: name as BackupName, version, container, content };
}

function findAccountsBlock(content: BlkBlock): BlkBlock | undefined {
  const settings = findBlock(content, 'settings');
  const customSettings = settings ? findBlock(settings, 'customSettings') : undefined;
  return (customSettings ? findBlock(customSettings, 'accounts') : undefined) ?? namedBlock(content, 'accounts');
}

function pickSourceAccountBlock(accounts: BlkBlock): BlkBlock | undefined {
  const withPresets = accounts.blocks.filter((entry) => findBlock(entry, 'slotbar_presets') !== undefined);
  return withPresets.find((entry) => entry.name.endsWith('.production'))
    ?? withPresets[0]
    ?? accounts.blocks.find((entry) => entry.name.endsWith('.production'))
    ?? accounts.blocks[0];
}

function readPresets(content: BlkBlock): ParsedPreset[] {
  const accounts = findAccountsBlock(content);
  const sourceAccount = accounts ? pickSourceAccountBlock(accounts) : undefined;
  const root = (sourceAccount ? findBlock(sourceAccount, 'slotbar_presets') : undefined)
    ?? namedBlock(content, 'slotbar_presets');
  return (root?.blocks ?? []).flatMap((country) => {
    const selected = intField(country, 'selected', 0);
    return country.params.filter(({ name }) => name === 'preset').flatMap((entry, index) => {
      if (entry.value.type !== 'string') return [];
      const parsed = parsePresetString(country.name, entry.value.value, index === selected);
      return parsed ? [parsed] : [];
    });
  });
}

function parsePresetString(country: string, raw: string, selected: boolean): ParsedPreset | null {
  const parts = raw.split('|');
  if (parts.length < 3) return null;
  const selectedCrewText = parts[0] ?? '';
  const crewIdsText = parts[1] ?? '';
  const vehiclesText = parts[2] ?? '';
  const title = parts[3] ?? '';
  const gameModeId = parts[4] ?? '';
  const crewInSlotsText = parts[5] ?? '';

  const selectedOnlineCrewId = /^\d+$/.test(selectedCrewText) ? Number(selectedCrewText) : -1;
  const crewIdTokens = crewIdsText ? crewIdsText.split(',') : [];
  const vehicleTokens = vehiclesText ? vehiclesText.split(',') : [];
  const slotCrewIds = crewInSlotsText
    ? crewInSlotsText.split(',').filter((token) => /^\d+$/.test(token)).map(Number)
    : [];

  const units: PresetUnit[] = [];
  const pairCount = Math.min(crewIdTokens.length, vehicleTokens.length);
  for (let i = 0; i < pairCount; i += 1) {
    const vehicle = vehicleTokens[i]?.trim() ?? '';
    const token = crewIdTokens[i]?.trim() ?? '';
    if (!vehicle || !/^\d+$/.test(token)) continue;
    units.push({ onlineCrewId: Number(token), vehicle });
  }

  const slotCrewOrder: number[] = [];
  const seen = new Set<number>();
  for (const id of slotCrewIds) {
    if (!seen.has(id)) {
      seen.add(id);
      slotCrewOrder.push(id);
    }
  }

  return { country, title, gameModeId, selected, selectedOnlineCrewId, slotCrewOrder, units };
}

function namedBlock(block: BlkBlock, name: string): BlkBlock | undefined {
  if (block.name === name) return block;
  for (const child of block.blocks) {
    const found = namedBlock(child, name);
    if (found) return found;
  }
}

function crewIdOfBlock(crew: BlkBlock): number {
  return Number(CREW_BLOCK_NAME.exec(crew.name)?.[1] ?? -1);
}

function countryCrewsOf(profile: BlkBlock, country: string): BlkBlock[] {
  return allCrews(profile).filter((crew) =>
    crew.params.some((param) => param.name === 'country' && param.value.type === 'string' && param.value.value === country),
  );
}

/**
 * Only allocate local crew slots for online crew IDs that actually hold at least one vehicle in
 * the country's presets, preserving their slotbar order from `crewInSlots` without importing
 * unused/historical empty slot IDs.
 */
function orderedOnlineCrewIdsForCountry(presets: readonly ParsedPreset[], country: string): number[] {
  const countryPresets = presets.filter((preset) => preset.country === country);
  const used = new Set<number>();
  for (const preset of countryPresets) {
    for (const { onlineCrewId } of preset.units) used.add(onlineCrewId);
  }
  const ordered: number[] = [];
  const seen = new Set<number>();
  for (const preset of countryPresets) {
    for (const id of preset.slotCrewOrder) {
      if (used.has(id) && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  for (const preset of countryPresets) {
    for (const { onlineCrewId } of preset.units) {
      if (!seen.has(onlineCrewId)) {
        seen.add(onlineCrewId);
        ordered.push(onlineCrewId);
      }
    }
  }
  return ordered;
}

function markFirstChoiceComplete(
  profile: BlkBlock,
  { research }: ProfileServices,
  presets: readonly ParsedPreset[],
): void {
  const earned = earnedUnlocks(profile);
  if (!FIRST_CHOSEN_UNIT_TYPES.some((id) => earned.has(id))) {
    addUnlock(profile, 'chosen_unit_type_tank');
  }
  const countries = [...new Set(presets.map(({ country }) => country))]
    .filter((country) => research.techTree.hasCountry(country));
  for (const country of countries) {
    if (!earned.has(country)) addUnlock(profile, country);
  }
  const hasChosenCountry = [...earned].some((id) => id.startsWith('chosen_country_'));
  if (!hasChosenCountry) {
    addUnlock(profile, `chosen_${countries[0] ?? 'country_usa'}`);
  }
}

function buildExistingCrewMappings(
  profile: BlkBlock,
  { research }: ProfileServices,
  presets: readonly ParsedPreset[],
  mappings: Map<string, CountryCrewMapping>,
): void {
  const countries = new Set(presets.map(({ country }) => country));
  for (const country of countries) {
    if (!research.techTree.hasCountry(country)) continue;
    const crews = countryCrewsOf(profile, country);
    const offlineCrewIds = crews.map(crewIdOfBlock).filter((id) => id >= 0);
    const onlineOrder = orderedOnlineCrewIdsForCountry(presets, country);
    const onlineToOffline = new Map<number, number>();
    for (let slot = 0; slot < Math.min(onlineOrder.length, offlineCrewIds.length); slot += 1) {
      onlineToOffline.set(onlineOrder[slot]!, offlineCrewIds[slot]!);
    }
    mappings.set(country, { onlineToOffline, offlineCrewIds });
  }
}

function applyVehicles(
  profile: BlkBlock,
  { research, equipment }: ProfileServices,
  presetVehicles: readonly string[],
  presets: readonly ParsedPreset[],
  slotLimit: number,
  tier: OfficialImportOptions['equipment'],
  mappings: Map<string, CountryCrewMapping>,
): void {
  const granted = new Set<string>();
  // Trace tech-tree prerequisites for vehicles present in slotbar presets.
  const next = [...presetVehicles];
  while (next.length) {
    const name = next.pop()!;
    if (granted.has(name)) continue;
    const vehicle = research.techTree.vehicle(name);
    if (!vehicle) continue;
    granted.add(name);
    addOwnedVehicle(profile, name);
    if ((vehicle.kind === 'research' || vehicle.kind === 'purchase') && vehicle.requires) next.push(vehicle.requires);
    next.push(...vehicle.parts);
  }

  if (tier !== 'stock') {
    for (const name of granted) {
      const facts = equipment.vehicle(name);
      if (!facts) continue;
      const enabledGroups = new Set<string>();
      for (const mod of facts.modifications) {
        // Never grant talismans or GE-only premium modifications when unlocking vehicle equipment.
        if (mod.name === TALISMAN || mod.goldenEagles > 0 || ownsModification(profile, name, mod.name)) continue;
        if (tier === 'basic' && !SURVIVAL.test(mod.name)) continue;
        const enable = mod.defaultEnabled && (!mod.exclusiveGroup || !enabledGroups.has(mod.exclusiveGroup));
        if (enable && mod.exclusiveGroup) enabledGroups.add(mod.exclusiveGroup);
        writeModificationRecord(profile, name, mod.name, {
          silverLionsSpent: 0, goldenEaglesSpent: 0, enabled: enable, count: Math.max(1, mod.maxCount),
        });
      }
      if (tier === 'full') {
        for (const weapon of facts.weapons) {
          if (weaponRecord(profile, name, weapon.name)) continue;
          writeWeaponRecord(profile, name, weapon.name, {
            silverLionsSpent: 0, goldenEaglesSpent: 0, count: Math.max(1, weapon.maxCount),
          });
        }
      }
    }
  }

  const countries = new Set(presets.map(({ country }) => country));
  for (const country of countries) {
    if (!research.techTree.hasCountry(country)) continue;
    const crews = countryCrewsOf(profile, country);
    const onlineOrder = orderedOnlineCrewIdsForCountry(presets, country);
    const targetSlots = Math.min(Math.max(crews.length, onlineOrder.length), Math.max(slotLimit, crews.length));
    while (crews.length < targetSlots) {
      crews.push(crewOf(profile, addCrew(profile, country))!);
    }

    const offlineCrewIds = crews.map(crewIdOfBlock).filter((id) => id >= 0);
    const onlineToOffline = new Map<number, number>();
    const onlineToCrew = new Map<number, BlkBlock>();
    for (let slot = 0; slot < Math.min(onlineOrder.length, crews.length); slot += 1) {
      const onlineId = onlineOrder[slot]!;
      const crew = crews[slot]!;
      const offlineId = crewIdOfBlock(crew);
      if (offlineId >= 0) {
        onlineToOffline.set(onlineId, offlineId);
        onlineToCrew.set(onlineId, crew);
      }
    }
    mappings.set(country, { onlineToOffline, offlineCrewIds });

    const countryPresets = presets.filter((entry) => entry.country === country);
    const selectedPreset = countryPresets.find((entry) => entry.selected) ?? countryPresets[0];
    const selectedAssignments = (selectedPreset?.units ?? []).flatMap(({ onlineCrewId, vehicle }) => {
      const crew = onlineToCrew.get(onlineCrewId);
      return crew && granted.has(vehicle) && research.techTree.vehicle(vehicle)?.country === country
        ? [{ crew, vehicle }]
        : [];
    });

    if (selectedAssignments.length > 0) {
      for (const crew of crews) emptyCrewSlot(crew);
      for (const { crew, vehicle } of selectedAssignments) putVehicleInCrew(crew, vehicle);
    }

    for (const preset of countryPresets) {
      for (const { onlineCrewId, vehicle } of preset.units) {
        const crew = onlineToCrew.get(onlineCrewId);
        if (!crew || !granted.has(vehicle) || research.techTree.vehicle(vehicle)?.country !== country) continue;
        trainCrewFor(crew, vehicle);
      }
    }
  }
}

/**
 * Re-key `content/settings/customSettings/accounts/<onlineUid>.production` to the target local
 * offline account id and rewrite every slotbar preset's crew ids to match the local profile.
 */
function remapGlobalAccountSettings(
  content: BlkBlock,
  userId: string,
  mappings: ReadonlyMap<string, CountryCrewMapping>,
  known: ReadonlySet<string>,
): void {
  const accounts = findAccountsBlock(content);
  if (!accounts) return;
  const source = pickSourceAccountBlock(accounts);
  if (!source) return;

  const targetAccount: BlkBlock = {
    name: `${userId}.production`,
    params: [...source.params],
    blocks: [...source.blocks],
  };
  accounts.blocks = [targetAccount];

  const slotbarPresets = findBlock(targetAccount, 'slotbar_presets');
  if (!slotbarPresets) return;

  for (const countryBlock of slotbarPresets.blocks) {
    const mapping = mappings.get(countryBlock.name);
    if (!mapping || mapping.offlineCrewIds.length === 0) continue;

    countryBlock.params = countryBlock.params.map((param) => {
      if (param.name !== 'preset' || param.value.type !== 'string') return param;
      const rewritten = rewritePresetString(countryBlock.name, param.value.value, mapping, known);
      return rewritten === null ? param : { name: 'preset', value: { type: 'string', value: rewritten } };
    });
  }
}

function rewritePresetString(
  country: string,
  raw: string,
  mapping: CountryCrewMapping,
  known: ReadonlySet<string>,
): string | null {
  const parsed = parsePresetString(country, raw, false);
  if (!parsed) return null;

  const remappedCrews: number[] = [];
  const remappedUnits: string[] = [];
  for (const { onlineCrewId, vehicle } of parsed.units) {
    if (!known.has(vehicle)) continue;
    const offlineCrewId = mapping.onlineToOffline.get(onlineCrewId);
    if (offlineCrewId === undefined) continue;
    remappedCrews.push(offlineCrewId);
    remappedUnits.push(vehicle);
  }

  const mappedSelected = parsed.selectedOnlineCrewId >= 0
    ? mapping.onlineToOffline.get(parsed.selectedOnlineCrewId)
    : undefined;
  const selectedCrewId = mappedSelected !== undefined && remappedCrews.includes(mappedSelected)
    ? mappedSelected
    : (remappedCrews[0] ?? -1);

  return [
    String(selectedCrewId),
    remappedCrews.join(','),
    remappedUnits.join(','),
    parsed.title,
    parsed.gameModeId,
    mapping.offlineCrewIds.join(','),
  ].join('|');
}

function readCachedLocalVersion(cacheFolder: string, fileName: BackupName): number {
  const path = join(cacheFolder, fileName);
  if (!existsSync(path)) return 0;
  try {
    const stats = lstatSync(path);
    if (!stats.isFile() || stats.size > 32 * 1024 * 1024) return 0;
    const block = readBackupBlk(readFileSync(path));
    const version = intField(block, 'version', 0);
    return Number.isInteger(version) && version > 0 ? version : 0;
  } catch {
    return 0;
  }
}

function clearCachedLocalFile(cacheFolder: string, fileName: BackupName): void {
  const path = join(cacheFolder, fileName);
  if (!existsSync(path)) return;
  try {
    rmSync(path, { force: true });
  } catch {
    // Best-effort cleanup; the bumped server version still forces a fresh pull on login.
  }
}
