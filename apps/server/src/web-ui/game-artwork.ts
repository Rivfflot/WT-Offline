/**
 * Browser-ready pictures from the player's own UI archives. Copy only the art
 * used by the commerce catalogues, then release the archive's backing buffer.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readArchive } from '@wto/vromfs';

const VEHICLES = 'ui/tex.vromfs.bin';
const PICTURES = 'ui/images.vromfs.bin';
const ATLAS = 'ui/atlases.vromfs.bin';
const VEHICLE_FOLDERS = ['tanks', 'aircrafts', 'ships'] as const;

const PRODUCT_ART = {
  eagles: 'images/ingame_currency_shop/eagles/item_icon_5.avif',
  warpoints: 'images/ingame_currency_shop/lions/item_icon_5.avif',
  'premium-gold': 'images/premium/premium_account_image.avif',
  'premium-gjn': 'images/premium/premium_account_image.avif',
};

const COUPON_ART = {
  vehicle: 'gameuiskin/item_type_blueprints.svg',
  skin: 'gameuiskin/item_type_skin.svg',
  decal: 'gameuiskin/item_type_decal.svg',
  attachable: 'gameuiskin/item_attachable.avif',
  unlock: 'gameuiskin/item_type_unlock.svg',
};

export interface GamePicture {
  readonly filename: string;
  readonly bytes: Uint8Array;
}

interface PictureLocation {
  readonly pack: string;
  readonly paths: readonly string[];
}

interface ArtworkSelection {
  readonly vehicles: readonly string[];
  readonly groups: readonly string[];
  readonly listings: ReadonlyArray<{ readonly category: string; readonly targetKey: string }>;
}

export class GameArtwork {
  readonly #gameFolder: string;
  readonly #report: (message: string) => void;
  readonly #locations = new Map<string, PictureLocation>();
  readonly #wanted = new Map<string, Set<string>>();
  readonly #loaded = new Map<string, Map<string, GamePicture>>();

  constructor(gameFolder: string, selection: ArtworkSelection, report: (message: string) => void) {
    this.#gameFolder = gameFolder;
    this.#report = report;
    for (const name of selection.vehicles) this.#register('vehicle', name, VEHICLES, vehiclePaths(name));
    for (const name of selection.groups) this.#register('group', name, VEHICLES, ['groups/' + name.toLowerCase() + '.avif']);
    for (const { category, targetKey } of selection.listings) {
      this.#registerListing(category, targetKey);
    }
    for (const [kind, path] of Object.entries(PRODUCT_ART)) this.#register('product', kind, PICTURES, [path]);
    for (const [kind, path] of Object.entries(COUPON_ART)) this.#register('coupon', kind, ATLAS, [path]);
  }

  image(kind: string, key: string): GamePicture | undefined {
    return this.#lookup(kind, key) ?? this.#lookup('coupon', kind);
  }

  #registerListing(category: string, key: string): void {
    const lower = key.toLowerCase();
    if (category === 'vehicle') this.#register(category, key, VEHICLES, vehiclePaths(lower));
    if (category === 'skin') {
      const [vehicle] = lower.split('/', 1);
      if (vehicle) this.#register(category, key, VEHICLES, vehiclePaths(vehicle));
    }
    if (category === 'attachable') this.#register(category, key, PICTURES, ['images/attachables/' + lower + '.avif']);
    if (category === 'unlock') this.#register(category, key, PICTURES, ['images/avatars/' + lower + '.avif']);
  }

  #register(kind: string, key: string, pack: string, paths: readonly string[]): void {
    this.#locations.set(kind + '/' + key.toLowerCase(), { pack, paths });
    const wanted = this.#wanted.get(pack) ?? new Set();
    for (const path of paths) wanted.add(path);
    this.#wanted.set(pack, wanted);
  }

  #lookup(kind: string, key: string): GamePicture | undefined {
    const location = this.#locations.get(kind + '/' + key.toLowerCase());
    if (!location) return undefined;
    const pictures = this.#loaded.get(location.pack) ?? this.#load(location.pack);
    for (const path of location.paths) {
      const picture = pictures.get(path);
      if (picture) return picture;
    }
  }

  #load(pack: string): Map<string, GamePicture> {
    const pictures = new Map<string, GamePicture>();
    this.#loaded.set(pack, pictures);
    try {
      const archive = readArchive(readFileSync(join(this.#gameFolder, pack)));
      const storedPaths = new Map([...archive.files.keys()].map((path) => [path.toLowerCase(), path]));
      for (const path of this.#wanted.get(pack) ?? []) {
        const storedPath = storedPaths.get(path);
        const bytes = storedPath ? archive.files.get(storedPath) : undefined;
        if (bytes) pictures.set(path, { filename: path, bytes: Buffer.from(bytes) });
      }
    } catch (error) {
      this.#report('web artwork ' + pack + ': ' + (error instanceof Error ? error.message : String(error)));
    }
    return pictures;
  }
}

function vehiclePaths(name: string): string[] {
  return VEHICLE_FOLDERS.map((folder) => folder + '/' + name.toLowerCase() + '.avif');
}
