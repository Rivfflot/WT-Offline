/**
 * Files shared by the local web pages, under /_wto/ui/:
 *   common.css, common.js           layout and helpers both pages load
 *   official-images.json            official image paths (static-ggc.gaijin.net) per vehicle /
 *                                   decor / item key, from the official market snapshot
 *
 *   labels.json                     the game's country and vehicle type names (ui-labels dataset)
 *   vehicle/<vehicle>.svg           the game's silhouette icon of a vehicle (web-icons dataset)
 *   flag/<country>.svg              the game's country flag (web-icons dataset)
 *   asset-pack/<path>               the player's own optional copy of official images, made by
 *                                   asset-pack-cli.ts into <data folder>/asset-pack/
 * Icons and names come from the player's game files at start-up; nothing of Gaijin's is shipped.
 * Image order on the pages: asset pack → official site (when reachable) → game files.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import type { WebIcons } from '../game-data/datasets/web-icons.ts';
import type { UiLabels } from '../game-data/datasets/ui-labels.ts';
import type { Service, ServiceRequest, ServiceResponse } from '../server/exchange.ts';
import { contentResponse, createStaticWebSite, notFound } from './web-helpers.ts';

const PREFIX = '/_wto/ui/';
const SHARED_FILES = createStaticWebSite(new URL('./web/', import.meta.url), ['common.css', 'common.js', 'official-images.json']);
const ICON_PATH = /^(vehicle|flag)\/([^/]+)\.svg$/;
const PACK_PREFIX = 'asset-pack/';
const PACK_TYPES: Readonly<Record<string, string>> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json; charset=utf-8' };

export class WebUiService implements Service {
  readonly name = 'web-ui';
  readonly #icons: WebIcons;
  readonly #labels: string;
  readonly #packDir: string;

  constructor(icons: WebIcons, labels: UiLabels, dataFolder: string) {
    this.#icons = icons;
    this.#labels = JSON.stringify(labels);
    this.#packDir = join(dataFolder, 'asset-pack');
  }

  accepts(request: ServiceRequest): boolean {
    return request.originalHost === undefined && request.method === 'GET' && request.path.startsWith(PREFIX);
  }

  handle(request: ServiceRequest): ServiceResponse {
    const subPath = request.path.slice(PREFIX.length);
    if (subPath === 'labels.json') return contentResponse(subPath, this.#labels, 'web ui: labels');
    if (subPath.startsWith(PACK_PREFIX)) return this.#packFile(subPath.slice(PACK_PREFIX.length));
    const icon = ICON_PATH.exec(subPath);
    if (icon) {
      const [, kind, name] = icon;
      const table = kind === 'vehicle' ? this.#icons.vehicles : this.#icons.flags;
      const svg = Object.hasOwn(table, name!) ? table[name!] : undefined;
      return svg ? contentResponse(subPath, svg, `web ui: ${kind} icon`) : notFound(`web ui: no ${kind} icon ${name}`);
    }
    return SHARED_FILES.serve(subPath, 'web ui') ?? notFound(`web ui 404: ${subPath}`);
  }

  /** A file of the player's asset pack; only image/json files inside the pack folder. */
  #packFile(relative: string): ServiceResponse {
    const decoded = decodeURIComponent(relative);
    const full = normalize(join(this.#packDir, decoded));
    const type = PACK_TYPES[decoded.slice(decoded.lastIndexOf('.')).toLowerCase()];
    if (!type || !full.startsWith(this.#packDir + sep) || !existsSync(full)) return notFound(`asset pack: no ${decoded}`);
    return { status: 200, headers: { 'content-type': type, 'cache-control': 'max-age=86400' }, body: readFileSync(full), logNotes: { summary: `asset pack: ${decoded}` } };
  }
}
