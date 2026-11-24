/**
 * Assemble the local service: data layer, save layer, rules, the
 * protocol-layer services, and the listening port.
 */
import type { Server } from 'node:net';
import { AccountStore } from './accounts/account-store.ts';
import { actionTable } from './char/actions/action-table.ts';
import { CharService } from './char/char-service.ts';
import { DownloadableContentService } from './downloadable-content/downloadable-content-service.ts';
import { DatasetCache } from './game-data/datasets/dataset-cache.ts';
import { multiplayerMissions } from './game-data/datasets/multiplayer-missions.ts';
import { reserveVehicles } from './game-data/datasets/reserve-vehicles.ts';
import { shopBranches } from './game-data/datasets/shop-branches.ts';
import { shopCountries } from './game-data/datasets/shop-countries.ts';
import { GameFiles } from './game-data/game-files.ts';
import { GameModes } from './game-modes/game-modes.ts';
import { LoginService } from './login/login-service.ts';
import { matchingRequests } from './matching/matching-requests.ts';
import { PlayerProfiles } from './profile/player-profiles.ts';
import { profileUpgrades } from './profile/profile-upgrades.ts';
import type { StartingContent } from './profile/starting-content.ts';
import { SaveStore } from './saves/save-store.ts';
import { createPortListener } from './server/port-listener.ts';
import { Router } from './server/router.ts';
import { TrafficLog } from './traffic-log/traffic-log.ts';

export interface LocalServiceOptions {
  /** The player's game folder; its data packs are read, never written. */
  readonly gameFolder: string;
  /** Accounts, saves and logs. */
  readonly dataFolder: string;
  readonly port: number;
  /** Start-up progress lines (static data extraction, game modes). */
  readonly report?: (line: string) => void;
}

export const LOOPBACK = '127.0.0.1';

export interface RunningLocalService {
  readonly logFolder: string;
  close(): Promise<void>;
}

export async function startLocalService(options: LocalServiceOptions): Promise<RunningLocalService> {
  const report = options.report ?? (() => {});
  const gameFiles = new GameFiles(options.gameFolder);
  // Static data first, before the port opens.
  const datasets = new DatasetCache(options.dataFolder, gameFiles, report);
  const gameModes = new GameModes(datasets.load(multiplayerMissions), datasets.load(shopCountries), report);
  const startingContent: StartingContent = { reserveVehicles: datasets.load(reserveVehicles), branches: datasets.load(shopBranches) };
  gameFiles.releasePacks();

  const saves = new SaveStore(options.dataFolder, profileUpgrades(startingContent));
  const profiles = new PlayerProfiles(saves, gameFiles, startingContent);
  // One store for both services: accounts registered at sign-in must be visible to char.
  const accounts = new AccountStore(options.dataFolder);
  const router = new Router([
    new LoginService(accounts),
    new CharService(actionTable({ profiles, accounts })),
    new DownloadableContentService(),
  ]);
  const log = new TrafficLog(options.dataFolder);
  const listener = createPortListener(router, matchingRequests({ gameModes }), log);
  await listen(listener.server, options.port);
  return {
    logFolder: log.folder,
    close: () => new Promise((resolve) => {
      listener.server.close(() => resolve());
      listener.destroyConnections();
    }),
  };
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, LOOPBACK, () => {
      server.off('error', reject);
      resolve();
    });
  });
}
