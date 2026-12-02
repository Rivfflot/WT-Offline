/**
 * Isolated JSON storage for server mods:
 * - per-player files under `<dataFolder>/saves/<userId>/mods/<safeModId>.json`
 * - shared mod state under `<dataFolder>/mods-data/<safeModId>.json`
 *
 * Keeping mod state outside `profile.blk` guarantees uninstalling a mod never corrupts stock saves.
 */
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { ModPlayerStorage, ModStorageApi } from '@wto/mods';
import { writeFileAtomic } from '../storage/atomic-file.ts';

export function createModStorage(dataFolder: string, modId: string): ModStorageApi {
  const safeMod = sanitizeSegment(modId);
  return {
    forPlayer(userId: string): ModPlayerStorage {
      const safeUser = sanitizeSegment(userId);
      const filePath = join(dataFolder, 'saves', safeUser, 'mods', `${safeMod}.json`);
      return createJsonFileStorage(filePath);
    },
    shared(): ModPlayerStorage {
      const filePath = join(dataFolder, 'mods-data', `${safeMod}.json`);
      return createJsonFileStorage(filePath);
    },
  };
}

function createJsonFileStorage(filePath: string): ModPlayerStorage {
  return {
    read<T = unknown>(): T | undefined {
      if (!existsSync(filePath)) return undefined;
      try {
        return JSON.parse(readFileSync(filePath, 'utf8')) as T;
      } catch {
        return undefined;
      }
    },
    write(value: unknown): void {
      writeFileAtomic(filePath, JSON.stringify(value, null, 2));
    },
    remove(): void {
      try {
        rmSync(filePath, { force: true });
      } catch { /* ignore */ }
    },
  };
}

function sanitizeSegment(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error(`invalid storage path segment "${raw}"`);
  }
  return cleaned;
}
