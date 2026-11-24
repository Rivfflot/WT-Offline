/**
 * Development entry point for editing a save (the save editor of docs/implementation notes
 * section A; the launcher will call the same profile functions).
 *
 *   node packages/local-service/src/save-cli.ts --game <game folder> --data <data folder>
 *        --player <login or user id> [--silver <n>] [--gold <n>] [--gjn <n>] [--free-rp <n>]
 *        [--give-item <item>[:<pieces>]]...
 *
 * --free-rp sets the free research points. --give-item gives classic
 * items from config/items.blk, as a reward would; it can be repeated.
 * Without any change it only prints the balance. The edit is written to the save; the game
 * shows it after its next profile update (any action, or signing in again).
 */
import { parseArgs } from 'node:util';
import { AccountStore } from './accounts/account-store.ts';
import { ClanStore } from './clans/clan-store.ts';
import { DatasetCache } from './game-data/datasets/dataset-cache.ts';
import { GameFiles } from './game-data/game-files.ts';
import type { ItemDefinition } from './game-data/datasets/item-catalogue.ts';
import { grantItem } from './items/item-grants.ts';
import { availableSquadronRp, clanMembershipOf, setAvailableSquadronRp } from './profile/profile-clan.ts';
import { balanceOf, setGjn, setGoldenEagles, setSilverLions } from './profile/profile-currency.ts';
import { remainingPremiumDays } from './profile/profile-entitlements.ts';
import { externalInventoryItems, grantExternalItem } from './profile/profile-external-inventory.ts';
import { ownedItems } from './profile/profile-items.ts';
import { freeResearchPoints, setFreeResearchPoints } from './profile/profile-research-points.ts';
import { serverTimeNow } from './profile/server-time.ts';
import { setUpProfiles } from './profiles-setup.ts';

const USAGE = 'usage: save-cli.ts --game <game folder> --data <data folder> --player <login or user id> '
  + '[--silver <n>] [--gold <n>] [--gjn <n>] [--free-rp <n>] [--squadron-rp <n>] '
  + '[--give-item <item>[:<pieces>]]... [--give-coupon <itemdefId>[:<qty>]]...';

function main(): number {
  const { values } = parseArgs({
    options: {
      game: { type: 'string' },
      data: { type: 'string' },
      player: { type: 'string' },
      silver: { type: 'string' },
      gold: { type: 'string' },
      gjn: { type: 'string' },
      'free-rp': { type: 'string' },
      'squadron-rp': { type: 'string' },
      'give-item': { type: 'string', multiple: true },
      'give-coupon': { type: 'string', multiple: true },
    },
  });
  if (!values.game || !values.data || !values.player) {
    console.error(USAGE);
    return 2;
  }
  const silver = optionalAmount(values.silver);
  const gold = optionalAmount(values.gold);
  const gjn = optionalAmount(values.gjn);
  const freeRp = optionalAmount(values['free-rp']);
  const squadronRp = optionalAmount(values['squadron-rp']);
  if (silver === null || gold === null || gjn === null || freeRp === null || squadronRp === null) {
    console.error('--silver, --gold, --gjn, --free-rp and --squadron-rp take a whole number of 0 or more');
    return 2;
  }
  const accounts = new AccountStore(values.data);
  const account = accounts.byLogin(values.player) ?? accounts.byUserId(values.player);
  if (!account) {
    console.error(`no player "${values.player}" in ${values.data}`);
    return 1;
  }
  const clans = new ClanStore(values.data);
  const gameFiles = new GameFiles(values.game);
  const datasets = new DatasetCache(values.data, gameFiles, () => {});
  const { profiles, research } = setUpProfiles(values.data, gameFiles, datasets);
  const gifts: { item: ItemDefinition; pieces: number }[] = [];
  for (const request of values['give-item'] ?? []) {
    const [name = '', piecesText = '1'] = request.split(':');
    const item = research.items.item(name);
    const pieces = optionalAmount(piecesText);
    if (!item || !pieces) {
      console.error(`--give-item: no classic item "${name}", or pieces not a whole number of 1 or more`);
      return 2;
    }
    gifts.push({ item, pieces });
  }
  const coupons: { itemdefId: number; quantity: number }[] = [];
  for (const request of values['give-coupon'] ?? []) {
    const [idText = '', qtyText = '1'] = request.split(':');
    const itemdefId = optionalAmount(idText);
    const quantity = optionalAmount(qtyText);
    if (!itemdefId || !quantity || !research.inventory.hasItemDef(itemdefId)) {
      console.error(`--give-coupon: unknown itemdef id "${idText}", or quantity not a whole number of 1 or more`);
      return 2;
    }
    coupons.push({ itemdefId, quantity });
  }
  const changes = silver !== undefined || gold !== undefined || gjn !== undefined || freeRp !== undefined || squadronRp !== undefined || gifts.length > 0 || coupons.length > 0;
  const now = serverTimeNow();
  const clanEarned = clans.earnedSquadronExpOf(account.userId);
  const profile = !changes
    ? profiles.profileOf(account.userId)
    : profiles.update(account.userId, (saved) => {
      clans.syncProfile(saved, account);
      if (silver !== undefined) setSilverLions(saved, silver);
      if (gold !== undefined) setGoldenEagles(saved, gold);
      if (gjn !== undefined) setGjn(saved, gjn);
      if (freeRp !== undefined) setFreeResearchPoints(saved, freeRp);
      if (squadronRp !== undefined) setAvailableSquadronRp(saved, squadronRp, clanEarned);
      for (const gift of gifts) grantItem(saved, gift.item, gift.pieces, now);
      for (const coupon of coupons) grantExternalItem(saved, coupon.itemdefId, coupon.quantity);
    });
  clans.syncProfile(profile, account);
  const balance = balanceOf(profile);
  const premiumDays = remainingPremiumDays(profile, now);
  const premiumNote = premiumDays > 0 ? `, premium: ${premiumDays}d` : '';
  const sqRp = availableSquadronRp(profile, clanEarned);
  const clanInfo = clanMembershipOf(profile);
  const clanNote = clanInfo.clanId !== '-1' ? `, clan: ${clanInfo.clanTag} ${clanInfo.clanName}` : '';
  console.log(`${account.login} (${account.userId}): ${balance.silverLions} silver lions, ${balance.goldenEagles} golden eagles, ${balance.gjn} GJN, ${freeResearchPoints(profile)} free research points, ${sqRp} squadron RP${premiumNote}${clanNote}`);
  const items = ownedItems(profile);
  if (items.length) console.log(`items: ${items.map((item) => `${item.id} x${item.count}`).join(', ')}`);
  const extItems = externalInventoryItems(profile);
  if (extItems.length) console.log(`extInventory: ${extItems.map((item) => `#${item.itemDefId} x${item.quantity}`).join(', ')}`);
  return 0;
}

/** undefined when not given, null when not a valid amount. */
function optionalAmount(text: string | undefined): number | undefined | null {
  if (text === undefined) return undefined;
  return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : null;
}

process.exitCode = main();
