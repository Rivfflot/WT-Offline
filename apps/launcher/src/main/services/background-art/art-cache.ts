import { join } from 'node:path';
import { app } from 'electron';

/** Where background pictures are cached: `<user data>/cache/background-art/<source>`. */
export function artCacheFolder(source: 'game' | 'official'): string {
  return join(app.getPath('userData'), 'cache', 'background-art', source);
}
