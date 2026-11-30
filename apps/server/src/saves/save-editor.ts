import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeBlk, findBlock, findParam, type BlkBlock } from '@wto/blk';
import { AccountStore, normalizedNickname, type Account } from '../accounts/account-store.ts';
import { ClanStore } from '../clans/clan-store.ts';
import { DatasetCache } from '../game-data/datasets/dataset-cache.ts';
import { playerRankThresholds } from '../game-data/datasets/rank-settings.ts';
import { GameFiles } from '../game-data/game-files.ts';
import { intField, stringField } from '../profile/blk-fields.ts';
import { appearance, DEFAULT_PILOT_ICON, setAppearance } from '../profile/profile-appearance.ts';
import { balanceOf, setGjnCents, setGoldenEagles, setSilverLions } from '../profile/profile-currency.ts';
import { remainingPremiumDays, setPremiumDays } from '../profile/profile-entitlements.ts';
import { ownedVehicles } from '../profile/profile-hangar.ts';
import { freeResearchPoints, playerExperience, setFreeResearchPoints, setPlayerExperience } from '../profile/profile-research-points.ts';
import { EULT_SESSION_RESULT } from '../profile/profile-trophies-log.ts';
import { researchPointsOf } from '../profile/profile-vehicle-research.ts';
import { serverTimeNow } from '../profile/server-time.ts';
import { setUpProfiles } from '../profiles-setup.ts';
import { loadTuning } from '../tuning/tuning.ts';
import { readSaveAvatar } from './save-avatars.ts';
import { loadSaveLabels, localizeMissionName, localizeVehicleName, type SaveLabels } from './save-labels.ts';

export interface SaveLocation {
  readonly gameFolder: string;
  readonly dataFolder: string;
}

export interface CurrencyEdits {
  readonly silverLions?: number | undefined;
  readonly goldenEagles?: number | undefined;
  readonly gjnCents?: number | undefined;
  readonly freeRp?: number | undefined;
}

function summary(account: Account, profile: BlkBlock | undefined, thresholds: readonly number[]) {
  const battles = profile ? battleEntries(profile) : [];
  const { userId, login, nick, created } = account;
  const xp = profile ? playerExperience(profile) : 0n;
  return {
    userId, login, nick, created,
    avatar: (profile && appearance(profile).pilotIcon) || DEFAULT_PILOT_ICON,
    level: thresholds.length ? thresholds.filter((threshold) => xp >= BigInt(threshold)).length : null,
    currencies: profile ? { ...balanceOf(profile), freeRp: freeResearchPoints(profile) } : null,
    vehicleCount: profile ? ownedVehicles(profile).size : 0,
    battleCount: battles.length,
    lastBattle: battles[0]?.time ?? null,
    premiumDays: profile ? remainingPremiumDays(profile, serverTimeNow()) : 0,
  };
}

export function readSaveSnapshot(dataFolder: string, userId: string): BlkBlock | undefined {
  if (!/^\d+$/.test(userId)) throw new Error('Invalid local account id.');
  try {
    return decodeBlk(readFileSync(join(dataFolder, 'saves', userId, 'profile.blk')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

function battleEntries(profile: BlkBlock, labels?: SaveLabels) {
  return (findBlock(profile, 'userlogs')?.blocks ?? [])
    .filter((entry) => intField(entry, 'type') === EULT_SESSION_RESULT)
    .map((entry) => {
      const body = findBlock(entry, 'body');
      const win = body && findParam(body, 'win')?.value;
      const mission = stringField(body, 'locName') || stringField(body, 'mission');
      const mode = stringField(body, 'eventId');
      const vehicles = (body && findBlock(body, 'aircrafts')?.params.map(({ name }) => name)) ?? [];
      return {
        id: entry.name,
        time: intField(entry, 'time'),
        won: win?.type === 'bool' ? win.value : null,
        mission,
        missionName: labels ? localizeMissionName(mission || mode, labels) : { en: mission || mode, zh: mission || mode },
        mode,
        vehicles,
        vehicleNames: vehicles.map((unitId) => (labels ? localizeVehicleName(unitId, labels) : { en: unitId, zh: unitId })),
        silverLions: intField(body, 'wpEarned'),
        researchPoints: intField(body, 'xpEarned'),
      };
    })
    .sort((a, b) => b.time - a.time || b.id.localeCompare(a.id));
}

function rankThresholds(dataFolder: string, gameFolder: string | undefined): readonly number[] {
  if (!gameFolder) return [];
  try {
    return new DatasetCache(dataFolder, new GameFiles(gameFolder), () => {}).load(playerRankThresholds);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export function listSaveSummaries(dataFolder: string, gameFolder?: string) {
  const accounts = new AccountStore(dataFolder).all();
  if (!accounts.length) return [];
  const thresholds = rankThresholds(dataFolder, gameFolder);
  return accounts.map((account) => summary(account, readSaveSnapshot(dataFolder, account.userId), thresholds));
}

export function readSaveDetails(dataFolder: string, userId: string, gameFolder?: string) {
  const account = new AccountStore(dataFolder).byUserId(userId);
  if (!account) return null;
  const profile = readSaveSnapshot(dataFolder, userId);
  const owned = profile ? [...ownedVehicles(profile)].sort() : [];
  const research = profile
    ? (findBlock(profile, 'unitResearch')?.blocks ?? []).map(({ name }) => ({ name, points: researchPointsOf(profile, name) }))
      .filter(({ points }) => points > 0)
    : [];
  const thresholds = rankThresholds(dataFolder, gameFolder);
  const labels = loadSaveLabels(dataFolder, gameFolder);
  return {
    save: summary(account, profile, thresholds),
    battles: profile ? battleEntries(profile, labels) : [],
    owned,
    research,
    maxLevel: thresholds.length || null,
  };
}

export interface AccountEdits {
  readonly nick?: string | undefined;
  readonly premiumDays?: number | undefined;
  readonly avatar?: string | undefined;
  readonly level?: number | undefined;
}

export function editSaveAccount(location: SaveLocation, userId: string, edits: AccountEdits): 'updated' | 'invalid-nick' | 'invalid-avatar' | 'invalid-level' | 'not-found' {
  const accounts = new AccountStore(location.dataFolder);
  if (!accounts.byUserId(userId)) return 'not-found';
  const nick = edits.nick === undefined ? undefined : normalizedNickname(edits.nick);
  if (edits.nick !== undefined && nick === undefined) return 'invalid-nick';
  const { avatar, level, premiumDays } = edits;
  if (avatar !== undefined && readSaveAvatar(location, avatar) === null) return 'invalid-avatar';
  let xp: number | undefined;
  if (level !== undefined) {
    const thresholds = rankThresholds(location.dataFolder, location.gameFolder);
    if (!thresholds.length || !Number.isSafeInteger(level) || level < 0 || level > thresholds.length) return 'invalid-level';
    xp = level === 0 ? 0 : thresholds[level - 1];
  }
  if (avatar !== undefined || xp !== undefined || premiumDays !== undefined) {
    updateProfile(location, accounts, userId, (profile) => {
      if (avatar !== undefined) setAppearance(profile, 'pilotIcon', avatar);
      if (xp !== undefined) setPlayerExperience(profile, BigInt(xp));
      if (premiumDays !== undefined) setPremiumDays(profile, premiumDays, serverTimeNow());
    });
  }
  return nick === undefined ? 'updated' : accounts.rename(userId, nick);
}

export function editSaveCurrencies(location: SaveLocation, userId: string, values: CurrencyEdits): boolean {
  const accounts = new AccountStore(location.dataFolder);
  if (!accounts.byUserId(userId)) return false;
  updateProfile(location, accounts, userId, (profile) => {
    if (values.silverLions !== undefined) setSilverLions(profile, values.silverLions);
    if (values.goldenEagles !== undefined) setGoldenEagles(profile, values.goldenEagles);
    if (values.gjnCents !== undefined) setGjnCents(profile, values.gjnCents);
    if (values.freeRp !== undefined) setFreeResearchPoints(profile, values.freeRp);
  });
  return true;
}

function updateProfile(location: SaveLocation, accounts: AccountStore, userId: string, change: (profile: BlkBlock) => void): void {
  const tuning = loadTuning(location.dataFolder, () => {});
  const gameFiles = new GameFiles(location.gameFolder);
  const datasets = new DatasetCache(location.dataFolder, gameFiles, () => {});
  const clans = new ClanStore(location.dataFolder, tuning.clans);
  const { profiles } = setUpProfiles(location.dataFolder, gameFiles, datasets, tuning, { accounts, clans });
  profiles.update(userId, change);
}
