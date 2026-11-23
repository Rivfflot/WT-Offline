/**
 * Assemble the local service: data layer, save layer, rules, the
 * protocol-layer services, and the listening port.
 */
import type { Server } from 'node:http';
import { AccountStore } from './accounts/account-store.ts';
import { actionTable } from './char/actions/action-table.ts';
import { CharService } from './char/char-service.ts';
import { GameFiles } from './game-data/game-files.ts';
import { LoginService } from './login/login-service.ts';
import { PlayerProfiles } from './profile/player-profiles.ts';
import { SaveStore } from './saves/save-store.ts';
import { createListener } from './server/http-listener.ts';
import { Router } from './server/router.ts';
import { TrafficLog } from './traffic-log/traffic-log.ts';

export interface LocalServiceOptions {
  /** The player's game folder; its data packs are read, never written. */
  readonly gameFolder: string;
  /** Accounts, saves and logs. */
  readonly dataFolder: string;
  readonly port: number;
}

export const LOOPBACK = '127.0.0.1';

export interface RunningLocalService {
  readonly logFolder: string;
  close(): Promise<void>;
}

export async function startLocalService(options: LocalServiceOptions): Promise<RunningLocalService> {
  const gameFiles = new GameFiles(options.gameFolder);
  const profiles = new PlayerProfiles(new SaveStore(options.dataFolder), gameFiles);
  const router = new Router([
    new LoginService(new AccountStore(options.dataFolder)),
    new CharService(actionTable({ profiles })),
  ]);
  const log = new TrafficLog(options.dataFolder);
  const server = createListener(router, log);
  await listen(server, options.port);
  return {
    logFolder: log.folder,
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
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
