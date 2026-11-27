/**
 * Vehicle wishlist persistence in profile.blk (cln_add_to_wish_list / cln_remove_from_wish_list).
 *
 * Binary & script contract (verified in aces.exe 2.61.0.37 0x967c30..0x96891b, getWishList
 * 0x1553470, and gui.vromfs.bin scripts/wishlist/wishlistManager.nut):
 *   wishList{
 *     units{
 *       us_m1_abrams{
 *         cmnts:t="optional note"
 *         ts:i64=1764260000
 *       }
 *     }
 *   }
 * - When reading profile.blk (0x967c40..0x967d8a), if top-level "wishList" is absent the client
 *   returns early without clearing its in-memory wishlist vector ([econ + 0xe868]). Keeping an
 *   empty wishList { units {} } block on removal ensures 0x967ebd..0x967f19 clears the client's
 *   vector immediately upon profile sync.
 * - Static limits come from char.vromfs.bin config/warpoints.blk: maxWishListSize:i=100 and
 *   maxWishListCommentSize:i=100 (exposed via getMaxWishListSize 0x1553450 and
 *   getMaxWishListCommentSize 0x1553460).
 */
import { ensureBlock, findBlock, type BlkBlock, type BlkParam } from '@wto/blk';
import { ACCEPTED, refused, type RuleOutcome } from '../research/rule-outcome.ts';
import type { TechTree } from '../research/tech-tree.ts';
import { int64Field, stringField } from './blk-fields.ts';
import { ownsVehicle } from './profile-hangar.ts';

const WISH_LIST_BLOCK = 'wishList';
const UNITS_BLOCK = 'units';
const COMMENT_PARAM = 'cmnts';
const TIMESTAMP_PARAM = 'ts';

/** Limits defined in char.vromfs.bin config/warpoints.blk (maxWishListSize / maxWishListCommentSize). */
export const DEFAULT_WISHLIST_LIMITS: WishlistLimits = {
  maxSize: 100,
  maxCommentLength: 100,
};

export interface WishlistLimits {
  readonly maxSize: number;
  readonly maxCommentLength: number;
}

export interface WishlistEntry {
  readonly unit: string;
  readonly comment: string;
  readonly timestampSec: number;
}

export function readWishlist(profile: BlkBlock): WishlistEntry[] {
  const unitsBlock = findBlock(findBlock(profile, WISH_LIST_BLOCK) ?? { name: '', params: [], blocks: [] }, UNITS_BLOCK);
  if (!unitsBlock) return [];
  return unitsBlock.blocks
    .filter((entry) => entry.name.length > 0)
    .map((entry) => ({
      unit: entry.name,
      comment: stringField(entry, COMMENT_PARAM),
      timestampSec: Number(int64Field(entry, TIMESTAMP_PARAM, 0n)),
    }));
}

export function hasWishlistUnit(profile: BlkBlock, unit: string): boolean {
  const unitsBlock = findBlock(findBlock(profile, WISH_LIST_BLOCK) ?? { name: '', params: [], blocks: [] }, UNITS_BLOCK);
  return unitsBlock !== undefined && unitsBlock.blocks.some((entry) => entry.name === unit);
}

export function addWishlistUnit(
  profile: BlkBlock,
  techTree: TechTree,
  unit: string,
  comment: string,
  timestampSec: number,
  limits: WishlistLimits = DEFAULT_WISHLIST_LIMITS,
): RuleOutcome {
  if (!unit || [...comment].length > limits.maxCommentLength) return refused('BAD_PARAMS');
  const vehicle = techTree.vehicle(unit);
  if (!vehicle || vehicle.kind === 'part' || vehicle.kind === 'hidden') return refused('BAD_PARAMS');
  if (ownsVehicle(profile, unit) || hasWishlistUnit(profile, unit)) return refused('NOT_AVAILABLE');
  const unitsBlock = ensureWishlistUnitsBlock(profile);
  if (unitsBlock.blocks.length >= limits.maxSize) return refused('NOT_AVAILABLE');

  const params: BlkParam[] = [];
  if (comment.length > 0) params.push({ name: COMMENT_PARAM, value: { type: 'string', value: comment } });
  params.push({ name: TIMESTAMP_PARAM, value: { type: 'int64', value: BigInt(Math.max(0, Math.trunc(timestampSec))) } });
  unitsBlock.blocks.push({ name: unit, params, blocks: [] });
  return ACCEPTED;
}

export function removeWishlistUnit(profile: BlkBlock, unit: string): RuleOutcome {
  if (!unit) return refused('BAD_PARAMS');
  const unitsBlock = ensureWishlistUnitsBlock(profile);
  unitsBlock.blocks = unitsBlock.blocks.filter((entry) => entry.name !== unit);
  return ACCEPTED;
}

function ensureWishlistUnitsBlock(profile: BlkBlock): BlkBlock {
  return ensureBlock(ensureBlock(profile, WISH_LIST_BLOCK), UNITS_BLOCK);
}
