/**
 * Read-only search and leaderboard queries over the local squadron directory
 *.
 */
import type { ClanTuning } from './clan-tuning.ts';
import { stripClanDecorators } from './clan-lifecycle.ts';
import { totalPeriodActivityOf, type ClanRecord } from './clan-types.ts';

export interface LeaderboardQuery {
  readonly start: number;
  readonly count: number;
  readonly sortField: string;
  readonly clanId?: string | undefined;
  readonly prefix?: string | undefined;
  readonly filterOpen?: boolean | undefined;
  readonly filterNotFull?: boolean | undefined;
  readonly filterAutoAccept?: boolean | undefined;
}

export function findClanInList(
  clans: readonly ClanRecord[],
  query: { readonly clanId?: string | undefined; readonly clanName?: string | undefined; readonly clanTag?: string | undefined },
): ClanRecord | undefined {
  if (query.clanId && query.clanId !== '-1') {
    const byId = clans.find((c) => c.id === query.clanId);
    if (byId) return byId;
  }
  if (query.clanName) {
    const lower = query.clanName.toLowerCase();
    const byName = clans.find((c) => c.name.toLowerCase() === lower);
    if (byName) return byName;
  }
  if (query.clanTag) {
    const lower = query.clanTag.toLowerCase();
    const byTag = clans.find((c) => c.tag.toLowerCase() === lower);
    if (byTag) return byTag;
  }
  return undefined;
}

export function queryClanLeaderboard(
  clans: readonly ClanRecord[],
  query: LeaderboardQuery,
  tuning: ClanTuning,
): ReadonlyArray<{ readonly clan: ClanRecord; readonly pos: number }> {
  const sorted = [...clans].sort((a, b) => metricOf(b, query.sortField, tuning) - metricOf(a, query.sortField, tuning));
  const withPos = sorted.map((clan, index) => ({ clan, pos: index }));
  if (query.clanId && query.clanId !== '-1') return withPos.filter((entry) => entry.clan.id === query.clanId);

  const prefix = query.prefix?.trim().toLowerCase() ?? '';
  const filtered = withPos.filter(({ clan }) => {
    if (query.filterOpen && clan.status === 'closed') return false;
    if (query.filterNotFull && clan.members.length >= clan.mlimit) return false;
    if (query.filterAutoAccept && !clan.autoaccept) return false;
    if (prefix) {
      const strippedTag = stripClanDecorators(clan.tag).toLowerCase();
      if (!clan.name.toLowerCase().includes(prefix) && !clan.tag.toLowerCase().includes(prefix) && !strippedTag.includes(prefix)) {
        return false;
      }
    }
    return true;
  });
  const start = Math.max(0, query.start);
  const count = query.count > 0 ? query.count : 20;
  return filtered.slice(start, start + count);
}

function metricOf(clan: ClanRecord, sortField: string, tuning: ClanTuning): number {
  switch (sortField) {
    case 'activity':
    case 'clan_activity_by_periods':
      return totalPeriodActivityOf(clan, tuning);
    case 'members_cnt':
      return clan.members.length;
    case 'dr_era5_arc':
      return clan.stats.dr_era5_arc;
    case 'dr_era5_sim':
      return clan.stats.dr_era5_sim;
    case 'dr_era5_hist':
    default:
      return clan.stats.dr_era5_hist;
  }
}
