/**
 * Assemble the players' profiles with the rules they depend on, the same way for the local
 * service and for the save editor (save-cli.ts): static data from the dataset cache, the
 * save store with its format upgrades, and the research and modification state kept up to date
 * (expired classic items removed).
 */
import type { DatasetCache } from './game-data/datasets/dataset-cache.ts';
import { reserveVehicles } from './game-data/datasets/reserve-vehicles.ts';
import { shopBranches } from './game-data/datasets/shop-branches.ts';
import type { GameFiles } from './game-data/game-files.ts';
import { PlayerProfiles } from './profile/player-profiles.ts';
import { profileUpgrades } from './profile/profile-upgrades.ts';
import type { StartingContent } from './profile/starting-content.ts';
import { refreshModuleState } from './modifications/module-state.ts';
import { removeExpiredItems } from './items/item-expiry.ts';
import { serverTimeNow } from './profile/server-time.ts';
import { refreshResearchState } from './research/research-state.ts';
import { loadResearchRules, type ResearchRules } from './research/research-rules.ts';
import { SaveStore } from './saves/save-store.ts';

export interface ProfileServices {
  readonly profiles: PlayerProfiles;
  readonly research: ResearchRules;
}

export function setUpProfiles(dataFolder: string, gameFiles: GameFiles, datasets: DatasetCache): ProfileServices {
  const startingContent: StartingContent = { reserveVehicles: datasets.load(reserveVehicles), branches: datasets.load(shopBranches) };
  const research = loadResearchRules(datasets);
  const saves = new SaveStore(dataFolder, profileUpgrades(startingContent));
  const profiles = new PlayerProfiles(saves, gameFiles, startingContent, (profile) => {
    refreshResearchState(profile, research);
    refreshModuleState(profile, research.equipment);
    removeExpiredItems(profile, serverTimeNow());
  });
  return { profiles, research };
}
